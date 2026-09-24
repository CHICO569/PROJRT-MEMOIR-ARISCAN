# --- Étape 1 : build Vite ---
FROM node:20-alpine AS build
WORKDIR /app

COPY package.json package-lock.json ./
# --legacy-peer-deps : @teachablemachine/image@0.8.5 déclare un peer tfjs@1.3.1 alors
# que le projet dépend directement de tfjs@^4.22.0 (conflit préexistant, reproductible
# aussi en local avec `npm ci` seul — pas introduit par Docker). Pas touché ici : sortir
# @teachablemachine/image changerait le comportement de SoilAnalysisPage.tsx, hors
# scope d'un ajout de Dockerfile.
RUN npm ci --legacy-peer-deps

COPY . .
# VITE_* est lu au BUILD (pas au runtime, contrairement au backend) : Vite les
# inline dans le bundle JS statique. Doivent donc être passés en --build-arg au
# `docker build` / dans docker-compose.yml, pas en variable d'env du conteneur final.
ARG VITE_API_BASE_URL
ARG VITE_SUPABASE_URL
ARG VITE_SUPABASE_ANON_KEY
ARG VITE_MISTRAL_API_KEY
ENV VITE_API_BASE_URL=$VITE_API_BASE_URL \
    VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY \
    VITE_MISTRAL_API_KEY=$VITE_MISTRAL_API_KEY
RUN npm run build

# --- Étape 2 : servir le build statique ---
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q -O- http://localhost:80/ || exit 1
