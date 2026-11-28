# Karylle CELE Exam API — production image.
# Build from the repository root:   docker build -f backend/Dockerfile -t karylle-cele-api .
# Run:  docker run --env-file backend/.env -p 4000:4000 karylle-cele-api
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
# Install only the workspaces the API needs (the Expo app is not part of this image).
RUN npm ci --workspace shared --workspace backend --include-workspace-root=false
COPY shared shared
COPY backend backend
RUN npm run build -w backend

FROM node:22-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY backend/package.json backend/
RUN npm ci --omit=dev --workspace backend --include-workspace-root=false && npm cache clean --force
COPY --from=build /app/backend/dist backend/dist
COPY backend/assets backend/assets
COPY database database
USER node
EXPOSE 4000
WORKDIR /app/backend
# Apply migrations, then start the API.
CMD ["sh", "-c", "node dist/db/migrate.js && node dist/server.js"]
