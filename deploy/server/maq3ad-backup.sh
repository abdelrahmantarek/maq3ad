#!/bin/sh
# Daily from cron: one dump of the database, and what the privacy page promises about time.
# Installed as /usr/local/sbin/maq3ad-backup (deploy/README.md):
#   maq3ad-backup <installation directory>
#
# - Dumps are kept 30 days at most (backupDays in apps/web/src/lib/legal.ts).
# - Server logs are kept 14 days at most (serverLogDays): the containers' logs are emptied
#   once a week.
set -eu

directory=${1:?usage: maq3ad-backup <installation directory>}
backups=$directory/backups
mkdir -p "$backups"
chmod 700 "$backups"

today=$(date +%F)
docker exec maq3ad-db pg_dump --username postgres --format custom maq3ad > "$backups/.maq3ad-$today.part"
mv "$backups/.maq3ad-$today.part" "$backups/maq3ad-$today.dump"

# "+29" is thirty days and older.
find "$backups" -name 'maq3ad-*.dump' -mtime +29 -delete
find "$backups" -name '.maq3ad-*.part' -mtime +1 -delete

if [ "$(date +%u)" = 1 ]; then
    for container in maq3ad-db maq3ad-api maq3ad-web maq3ad-admin; do
        log=$(docker inspect --format '{{.LogPath}}' "$container" 2>/dev/null) || continue
        [ -n "$log" ] || continue
        : > "$log"
        rm -f "$log".*
    done
fi
