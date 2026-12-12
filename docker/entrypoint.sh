#!/bin/sh
set -eu

# Map Altare-provided MySQL env vars to Laravel Go's DATABASE_URL when present.
# Prefer MYSQL_URL if Altare provides it; otherwise compose from MYSQL_* parts.
if [ -z "${DATABASE_URL:-}" ]; then
  if [ -n "${MYSQL_URL:-}" ]; then
    export DATABASE_URL="${MYSQL_URL}"
  elif [ -n "${MYSQL_HOST:-}" ]; then
    MYSQL_PORT="${MYSQL_PORT:-3306}"
    MYSQL_USER="${MYSQL_USER:-root}"
    MYSQL_PASSWORD="${MYSQL_PASSWORD:-}"
    MYSQL_DATABASE="${MYSQL_DATABASE:-app}"
    export DATABASE_URL="mysql://${MYSQL_USER}:${MYSQL_PASSWORD}@${MYSQL_HOST}:${MYSQL_PORT}/${MYSQL_DATABASE}"
  fi
fi

# Map Altare-provided Redis env vars to REDIS_URL when present.
# Prefer REDIS_URL if Altare provides it; otherwise compose from REDIS_* parts.
if [ -z "${REDIS_URL:-}" ]; then
  if [ -n "${REDIS_URL:-}" ]; then
    export REDIS_URL="${REDIS_URL}"
  elif [ -n "${REDIS_HOST:-}" ]; then
    REDIS_PORT="${REDIS_PORT:-6379}"
    REDIS_SCHEME="redis"
    if [ "${REDIS_TLS:-false}" = "true" ] || [ "${REDIS_TLS:-0}" = "1" ]; then
      REDIS_SCHEME="rediss"
    fi
    REDIS_AUTH=""
    if [ -n "${REDIS_USERNAME:-}" ] || [ -n "${REDIS_PASSWORD:-}" ]; then
      REDIS_AUTH="${REDIS_USERNAME:-}:${REDIS_PASSWORD:-}@"
    fi
    REDIS_DB_SUFFIX=""
    if [ -n "${REDIS_DB:-}" ]; then
      REDIS_DB_SUFFIX="/${REDIS_DB}"
    fi
    export REDIS_URL="${REDIS_SCHEME}://${REDIS_AUTH}${REDIS_HOST}:${REDIS_PORT}${REDIS_DB_SUFFIX}"
  fi
fi

# Ensure the app listens on the container/Altare port.
export SERVER_HOST="${SERVER_HOST:-0.0.0.0}"
export SERVER_PORT="${SERVER_PORT:-${PORT:-8080}}"

# Safe defaults for production container.
export APP_ENV="${APP_ENV:-production}"
export APP_DEBUG="${APP_DEBUG:-false}"
export LOG_CHANNEL="${LOG_CHANNEL:-stderr}"

# Run pending migrations on boot (safe for rolling deploys; fails fast on error).
echo "Running migrations..."
./app migrate --force

# Start queue worker in background for database/redis queue jobs.
./app queue:work --sleep 2 >/proc/1/fd/1 2>/proc/1/fd/2 &

echo "Starting server on ${SERVER_HOST}:${SERVER_PORT}..."
exec ./app
