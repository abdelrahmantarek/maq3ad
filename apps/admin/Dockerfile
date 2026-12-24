# Build from the root of the repository, the lock file lives there:
#   docker build -f apps/admin/Dockerfile -t maq3ad-admin .
#
# The image serves the built panel on port 8080 and hands /api/panel/ to the API at API_UPSTREAM
# (host:port), as "Serving it" in README.md asks.

FROM node:22-slim AS build
ENV CI=true
RUN npm install --global pnpm@11.23.0
WORKDIR /repository

# Packages first: they change far less often than the code.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/admin/package.json apps/admin/
COPY apps/web/package.json apps/web/
COPY packages/seatmap/package.json packages/seatmap/
COPY packages/controls/package.json packages/controls/
# Fails when a package differs from the lock file instead of quietly taking another one.
RUN pnpm install --frozen-lockfile --filter "@maq3ad/admin..."

COPY packages/controls packages/controls
COPY packages/seatmap packages/seatmap
COPY apps/admin apps/admin
ENV VITE_API_MODE=live
RUN pnpm --filter "@maq3ad/admin" build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS final
COPY apps/admin/nginx/headers.conf /etc/nginx/snippets/headers.conf
# The image fills in ${API_UPSTREAM} when it starts.
COPY apps/admin/nginx/default.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repository/apps/admin/dist /usr/share/nginx/html
EXPOSE 8080
