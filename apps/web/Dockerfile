# Build from the root of the repository, the shared packages live in packages/:
#   docker build -f apps/web/Dockerfile --network host \
#     --build-arg NEXT_PUBLIC_SITE_URL=https://… --build-arg API_INTERNAL_URL=http://… \
#     --build-arg SITE_OPERATOR_NAME=… --build-arg SITE_CONTACT_EMAIL=… --build-arg SITE_HOSTING_COUNTRY=… \
#     --build-arg NEXT_DEPLOYMENT_ID=… -t maq3ad-web .
#
# The build prerenders the public pages, so the API has to answer at API_INTERNAL_URL while it runs.
# The same address is written into the rule that forwards /api/app: run the image with the value it
# was built with.

FROM node:22-slim AS build
ENV CI=true NEXT_TELEMETRY_DISABLED=1
RUN npm install --global pnpm@11.23.0
WORKDIR /repository

# Packages first: they change far less often than the code.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/web/package.json apps/web/
COPY apps/admin/package.json apps/admin/
COPY packages/seatmap/package.json packages/seatmap/
COPY packages/controls/package.json packages/controls/
# Fails when a package differs from the lock file instead of quietly taking another one.
RUN pnpm install --frozen-lockfile --filter "@maq3ad/web..."

COPY packages/seatmap packages/seatmap
COPY packages/controls packages/controls
COPY apps/web apps/web

ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_API_MODE=live
ARG API_INTERNAL_URL
ARG SITE_OPERATOR_NAME
ARG SITE_CONTACT_EMAIL
ARG SITE_HOSTING_COUNTRY
# Names the release: an open page that meets another one loads itself again.
ARG NEXT_DEPLOYMENT_ID
RUN pnpm --filter "@maq3ad/web" build

FROM node:22-slim AS final
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
# The server reads it again when it starts, and it has to be the one of the build.
ARG NEXT_DEPLOYMENT_ID
ENV NEXT_DEPLOYMENT_ID=$NEXT_DEPLOYMENT_ID
# The cache of prerendered pages and of converted pictures is written below .next while it runs.
COPY --from=build --chown=node:node /repository /repository
WORKDIR /repository/apps/web
USER node
EXPOSE 3000
CMD ["node_modules/.bin/next", "start", "--port", "3000", "--hostname", "0.0.0.0"]
