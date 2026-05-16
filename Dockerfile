FROM oven/bun:1-alpine

WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile --production

COPY src/ ./src/
COPY tsconfig.json ./

COPY resources/clusters.bin ./resources/

EXPOSE 3000

CMD ["bun", "src/index.ts"]
