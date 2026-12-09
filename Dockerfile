# Stage 1: Build the frontend
FROM node:24-alpine AS builder
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Stage 2: Install production dependencies and run backend
FROM node:24-alpine AS runner
WORKDIR /app

RUN npm ci --prefix backend --only=production

COPY --from=builder /app/dist ./dist
COPY backend/ ./backend/

ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

CMD ["node", "backend/server.js"]
