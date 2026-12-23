#!/bin/bash
# Puts a release into service on the server. The "deploy" job of .github/workflows/ci.yml calls it
# over SSH with a key that may run nothing else (deploy/README.md):
#
#   restrict,command="/usr/local/sbin/maq3ad-deploy" ssh-ed25519 AAAA… deploy
#
# The command the job sends is the commit. Standard input is a tar stream with api.tar.gz,
# web.tar.gz and admin.tar.gz: the three images as "docker save" wrote them, tagged with the commit.
#
# Nothing from the stream is run on this machine. The compose file, the settings and this script are
# the copies installed here by hand, so a release decides what runs inside the three containers and
# nothing else. An image under any other name is refused before it is loaded: the machine may serve
# other projects, and a loaded image replaces the local one of the same name.
set -euo pipefail

home=${MAQ3AD_HOME:-/opt/maq3ad}
commit=${SSH_ORIGINAL_COMMAND:-${1:-}}
parts=(api web admin)

say() { printf '%s %s\n' "$(date -u +%H:%M:%S)" "$*"; }
fail() { say "FAILED: $*"; exit 1; }
compose() { docker compose --project-directory "$home" --file "$home/compose.yml" "$@" < /dev/null; }
release() { sed --in-place "s/^RELEASE=.*/RELEASE=$1/" "$home/.env"; }

# The site was built against sample data: every cached page is renewed from this installation's API,
# and the public pages are asked for once, so that the first visitor does not wait for them. A new
# container starts from the built pages again, so this follows every start of one.
renew() {
    local web secret lists html details pictures path
    web=$(sed --quiet 's/^WEB_ADDRESS=//p' .env)
    secret=$(sed --quiet 's/^REVALIDATE_SECRET=//p' web.env)
    page() { curl --silent --max-time 60 "http://$web:3000$1" || true; }
    if printf 'header = "Authorization: Bearer %s"\n' "$secret" | curl --config - --fail --silent --show-error \
        --max-time 30 --request POST --header "Content-Type: application/json" \
        --data '{"tags":["matches","pitches"]}' --output /dev/null "http://$web:3000/internal/revalidate"; then
        lists=(/ar /en /ar/matches /en/matches /ar/pitches /en/pitches)
        html=$(for path in "${lists[@]}"; do page "$path"; done)
        # The lists link to every match and every pitch: those pages are asked for as well.
        details=$(grep --only-matching --extended-regexp 'href="/(ar|en)/(matches|pitches)/[a-z0-9-]+"' <<< "$html" \
            | cut --delimiter '"' --fields 2 | sort --unique | head --lines 120 || true)
        for path in $details; do page "$path" > /dev/null; done
        # The first request for a picture converts it: the ones these pages show are asked for in every
        # size they list.
        pictures=$(grep --only-matching --extended-regexp '/_next/image\?[^" ]+' <<< "$html" \
            | sed 's/&amp;/\&/g' | sort --unique | head --lines 60 || true)
        for path in $pictures; do
            curl --silent --output /dev/null --max-time 60 --header "Accept: image/avif,image/webp,*/*" \
                "http://$web:3000$path" || true
        done
        say "cached pages renewed: $((${#lists[@]} + $(wc --words <<< "$details"))) pages and $(wc --words <<< "$pictures") pictures asked for"
    else
        say "warning: the cached pages were not renewed; they follow within their usual time"
    fi
}

# By hand on the server, after a container of the site was created anew: maq3ad-deploy renew
if [[ -z ${SSH_ORIGINAL_COMMAND:-} && ${1:-} == renew ]]; then
    cd "$home"
    renew
    exit 0
fi

[[ $commit =~ ^[0-9a-f]{40}$ ]] || fail "expected a commit: 40 hexadecimal characters"
cd "$home"

umask 077
exec 9> "$home/.deploy.lock"
flock --nonblock 9 || fail "another deployment is running"
# The job sees every line, and so does the next person who wonders what happened.
exec > >(tee --append "$home/deploy.log") 2>&1

work=$(mktemp --directory "$home/incoming.XXXXXX")
trap 'rm -rf "$work"' EXIT

say "receiving $commit"
# Four gibibytes at most, and only the three names that are expected.
head --bytes 4294967296 | tar --extract --directory "$work" --no-same-owner --no-same-permissions \
    "${parts[@]/%/.tar.gz}"

for part in "${parts[@]}"; do
    python3 - "$work/$part.tar.gz" "maq3ad-$part:$commit" <<'PYTHON' || fail "$part.tar.gz does not hold exactly maq3ad-$part:$commit"
import json
import sys
import tarfile

archive, expected = sys.argv[1], sys.argv[2]
names = set()
with tarfile.open(archive, "r:gz") as tar:
    for member in tar:
        if member.name == "manifest.json":
            for image in json.load(tar.extractfile(member)):
                names.update(image.get("RepoTags") or [])
        elif member.name == "index.json":
            for manifest in json.load(tar.extractfile(member)).get("manifests", []):
                name = (manifest.get("annotations") or {}).get("io.containerd.image.name")
                if name:
                    names.add(name)
names = {name.removeprefix("docker.io/library/") for name in names}
sys.exit(0 if names == {expected} else 1)
PYTHON
done

for part in "${parts[@]}"; do
    docker load --quiet --input "$work/$part.tar.gz" > /dev/null
    docker image inspect "maq3ad-$part:$commit" > /dev/null 2>&1 || fail "maq3ad-$part:$commit did not arrive"
done
rm -rf "$work"
say "images loaded"

previous=$(sed --quiet 's/^RELEASE=//p' .env)
mkdir --parents backups
chmod 700 backups
stamp=$(date -u +%Y%m%d-%H%M)
docker exec maq3ad-db pg_dump --username postgres --format custom maq3ad > "backups/.maq3ad-before-$stamp.part"
mv "backups/.maq3ad-before-$stamp.part" "backups/maq3ad-before-${commit:0:7}-$stamp.dump"
say "database saved"

release "$commit"
if ! compose run --rm -T tools db migrate; then
    release "$previous"
    fail "the migration did not run; nothing was restarted"
fi
say "database migrated"

if ! compose up --detach --remove-orphans --wait --wait-timeout 300; then
    release "$previous"
    say "the release did not become healthy: going back to ${previous:0:7}"
    compose up --detach --remove-orphans --wait --wait-timeout 300 || true
    fail "went back to ${previous:0:7}; the database keeps the new migrations"
fi
say "containers healthy"

renew

docker image ls --format '{{.Repository}}:{{.Tag}}' \
    | grep --extended-regexp '^maq3ad-(api|web|admin):' \
    | grep --invert-match --fixed-strings --regexp ":$commit" --regexp ":$previous" \
    | xargs --no-run-if-empty docker image rm > /dev/null 2>&1 || true

say "done: ${commit:0:7} is in service"
