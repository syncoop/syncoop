FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The settings are part of the built files: build again after a change
ARG VITE_TITLE VITE_API_BASE=/api VITE_DEFAULT_COUNTRY VITE_LEGAL_SERVICE VITE_LEGAL_COMPANY VITE_LEGAL_ADDRESS VITE_LEGAL_JURISDICTION \
  VITE_LEGAL_EMAIL VITE_LEGAL_FORM VITE_LEGAL_REGISTRATION VITE_LEGAL_VAT VITE_LEGAL_PHONE VITE_LEGAL_DIRECTOR VITE_LEGAL_HOST \
  VITE_LEGAL_HOST_ADDRESS VITE_LEGAL_HOST_PHONE VITE_LEGAL_STORAGE VITE_LEGAL_MEDIATOR VITE_LEGAL_REVIEWED
RUN npm run build

FROM caddy:2-alpine
RUN addgroup -S -g 10001 caddy \
  && adduser -S -D -H -u 10001 -G caddy -h /data caddy \
  && setcap -r /usr/bin/caddy \
  && chown -R caddy:caddy /data /config
COPY Caddyfile Caddyfile.https routes.caddy /etc/caddy/
COPY --from=build /app/dist /srv
USER caddy
