FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM nginx:1.31-alpine
# nginx renders templates/*.template with the environment on start (only variables that are set as env vars are replaced)
COPY nginx/default.conf.template /etc/nginx/templates/default.conf.template
ENV NGINX_AUTH_RATE=60r/m NGINX_AUTH_BURST=20
RUN apk upgrade --no-cache
COPY --from=build /app/dist/dodem-frontend/browser /usr/share/nginx/html
EXPOSE 80
