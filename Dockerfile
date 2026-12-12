# syntax=docker/dockerfile:1

FROM node:26-alpine AS frontend
WORKDIR /src
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM golang:1.27-alpine AS builder
WORKDIR /src
RUN apk add --no-cache git ca-certificates tzdata
COPY go.mod go.sum ./
RUN go mod download
COPY . .
COPY --from=frontend /src/public/build ./public/build
RUN CGO_ENABLED=0 GOOS=linux go build -trimpath -ldflags="-s -w" -o /out/app .

FROM alpine:3.20
WORKDIR /app
RUN apk add --no-cache ca-certificates tzdata wget \
    && adduser -D -H -u 10001 appuser
COPY --from=builder /out/app ./app
COPY --from=builder /src/public ./public
COPY --from=builder /src/resources/views ./resources/views
COPY --from=builder /src/database ./database
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh \
    && mkdir -p storage/framework/cache storage/framework/sessions storage/framework/views storage/logs \
    && chown -R appuser:appuser /app
USER appuser
ENV SERVER_HOST=0.0.0.0
ENV SERVER_PORT=8080
EXPOSE 8080
ENTRYPOINT ["/entrypoint.sh"]
