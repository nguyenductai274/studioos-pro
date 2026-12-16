# syntax=docker/dockerfile:1
# Một image dùng cho cả web và worker.
# Image đầy đủ (không phải -slim) đã có openssl cho Prisma.
FROM node:22-bookworm AS base
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM deps AS build
COPY . .
RUN npx prisma generate && npx next build \
 && cp -r .next/static .next/standalone/.next/static \
 && cp -r public .next/standalone/public

FROM base AS runner
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 NEXT_TELEMETRY_DISABLED=1
COPY --from=build /app ./
RUN useradd -m studioos && mkdir -p /app/backups && chown -R studioos /app/backups
USER studioos
EXPOSE 3000
# Áp dụng migration rồi chạy server Next.js standalone
CMD ["sh", "-c", "npx prisma migrate deploy && node .next/standalone/server.js"]
