FROM node:22-alpine AS base
WORKDIR /app
RUN apk add --no-cache openssl

COPY package*.json ./
RUN npm ci

COPY prisma ./prisma
RUN npx prisma generate --schema=prisma/schema.postgres.prisma

COPY src ./src

EXPOSE 5000
CMD ["sh", "-c", "npx prisma db push --schema=prisma/schema.postgres.prisma && node src/server.js"]
