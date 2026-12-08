# Two stages: build tools are needed only if better-sqlite3 has to compile
# from source, so they stay out of the final image.
FROM node:22-slim AS build
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ \
    && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
# postinstall copies Leaflet/mgrs into public/, so it needs scripts/ present.
COPY scripts ./scripts
RUN npm ci --omit=dev
COPY public ./public
COPY src ./src

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000 \
    DB_PATH=/data/maps.db
COPY --from=build /app ./
EXPOSE 3000
CMD ["node", "src/server.js"]
