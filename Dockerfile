FROM node:24-bookworm-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates && rm -rf /var/lib/apt/lists/* && npm install --global pnpm@11.15.1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --prod --frozen-lockfile
COPY src src
COPY twiggy_genie_v1 twiggy_genie_v1
ENV PORT=4000
EXPOSE 4000
CMD ["node","--import","tsx","src/server.ts"]
