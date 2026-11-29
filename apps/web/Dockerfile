FROM node:22-alpine AS build
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate
WORKDIR /workspace

COPY package.json pnpm-workspace.yaml tsconfig.base.json ./
COPY lib/syncro/packages/client/package.json lib/syncro/packages/client/
COPY lib/syncro/packages/react/package.json lib/syncro/packages/react/
COPY lib/syncro/packages/ui/package.json lib/syncro/packages/ui/
COPY packages/platform-web/package.json packages/platform-web/
COPY apps/web/package.json apps/web/

RUN pnpm install --no-frozen-lockfile

COPY lib/syncro/packages/ lib/syncro/packages/
COPY packages/platform-web/ packages/platform-web/
COPY apps/web/ apps/web/

ARG VITE_SYNCRO_DIRECTORY_BASE_URL=""
ENV VITE_SYNCRO_DIRECTORY_BASE_URL=$VITE_SYNCRO_DIRECTORY_BASE_URL

RUN pnpm --filter @syncro/platform-app build

FROM nginx:alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /workspace/apps/web/dist /usr/share/nginx/html
EXPOSE 80
