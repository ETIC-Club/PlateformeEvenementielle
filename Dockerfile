# Image unique de l'application : sert l'app (`next start`) et lance aussi les migrations et le seed
# (drizzle-kit et tsx sont des devDependencies : on les garde dans l'image pour ces commandes).
# La production reste sur Vercel : cette image sert au développement local et aux démos.

FROM node:24-alpine AS base
RUN npm install -g pnpm@12.16.1
WORKDIR /app

# 1. Dépendances (couche mise en cache tant que le lockfile ne change pas)
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

# 2. Build de production
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN pnpm build

# 3. Image finale
FROM base AS runner
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app ./
USER node
EXPOSE 3000
CMD ["pnpm", "start"]
