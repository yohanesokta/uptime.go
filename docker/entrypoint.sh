#!/bin/sh
set -eu

# Write Altare CA certs from env (base64) to files so DB/Redis clients/tools can use them.
# This keeps certs out of the image/repo (supply via GitHub/Altare secrets).
mkdir -p /app/storage/certs
if [ -n "${MYSQL_CA_CERT_B64:-}" ]; then
  printf '%s' "$MYSQL_CA_CERT_B64" | base64 -d > /app/storage/certs/mysql-ca.crt
  export MYSQL_CA_CERT_PATH="${MYSQL_CA_CERT_PATH:-/app/storage/certs/mysql-ca.crt}"
fi
if [ -n "${REDIS_CA_CERT_B64:-}" ]; then
  printf '%s' "$REDIS_CA_CERT_B64" | base64 -d > /app/storage/certs/redis-ca.crt
  export REDIS_CA_CERT_PATH="${REDIS_CA_CERT_PATH:-/app/storage/certs/redis-ca.crt}"
fi
# Bundle system CAs + Altare self-signed DB certs. Go's crypto/x509 respects
# SSL_CERT_FILE, so MySQL (tls=true) and Redis (rediss://) verify Altare certs.
if [ -n "${MYSQL_CA_CERT_B64:-}" ] || [ -n "${REDIS_CA_CERT_B64:-}" ]; then
  : > /app/storage/certs/altare-db-ca.pem
  [ -f /etc/ssl/certs/ca-certificates.crt ] && cat /etc/ssl/certs/ca-certificates.crt >> /app/storage/certs/altare-db-ca.pem
  [ -f /app/storage/certs/mysql-ca.crt ] && cat /app/storage/certs/mysql-ca.crt >> /app/storage/certs/altare-db-ca.pem
  [ -f /app/storage/certs/redis-ca.crt ] && { printf '\n' >> /app/storage/certs/altare-db-ca.pem; cat /app/storage/certs/redis-ca.crt >> /app/storage/certs/altare-db-ca.pem; }
  export DB_CA_BUNDLE_PATH="${DB_CA_BUNDLE_PATH:-/app/storage/certs/altare-db-ca.pem}"
  export SSL_CERT_FILE="$DB_CA_BUNDLE_PATH"
fi

# Map Altare-provided MySQL env vars to Laravel Go's DATABASE_URL when present.
# Prefer DATABASE_URL if already set; then MYSQL_URL; then compose from MYSQL_* parts.
if [ -z "${DATABASE_URL:-}" ]; then
  if [ -n "${MYSQL_URL:-}" ]; then
    export DATABASE_URL="${MYSQL_URL}"
  elif [ -n "${MYSQL_HOST:-}" ]; then
    MYSQL_PORT="${MYSQL_PORT:-3306}"
    MYSQL_USER="${MYSQL_USER:-root}"
    MYSQL_PASSWORD="${MYSQL_PASSWORD:-}"
    MYSQL_DATABASE="${MYSQL_DATABASE:-app}"
    export DATABASE_URL="mysql://${MYSQL_USER}:${MYSQL_PASSWORD}@${MYSQL_HOST}:${MYSQL_PORT}/${MYSQL_DATABASE}?tls=true"
  fi
fi

# Altare MySQL requires TLS. go-sql-driver/mysql expects tls=... (not ssl-mode).
# Use tls=true for compatibility (Altare requires TLS; CA cert files are also written above).
case "${DATABASE_URL:-}" in
  mysql://*|mariadb://*)
    if printf '%s' "$DATABASE_URL" | grep -Eq '([?&])ssl-mode='; then
      DATABASE_URL="$(printf '%s' "$DATABASE_URL" | sed -E 's/([?&])ssl-mode=[^&]*/\1tls=true/g')"
      export DATABASE_URL
    fi
    # Prefer verified TLS (CA bundle via SSL_CERT_FILE) over any stale skip-verify.
    DATABASE_URL="$(printf '%s' "$DATABASE_URL" | sed -E 's/([?&])tls=skip-verify/\1tls=true/g')"
    export DATABASE_URL
    if ! printf '%s' "$DATABASE_URL" | grep -Eq '([?&])tls='; then
      if printf '%s' "$DATABASE_URL" | grep -q '?'; then
        export DATABASE_URL="${DATABASE_URL}&tls=true"
      else
        export DATABASE_URL="${DATABASE_URL}?tls=true"
      fi
    fi
    ;;
esac

# Map Altare-provided Redis env vars to REDIS_URL when present.
# Prefer REDIS_URL if already set; otherwise compose from REDIS_* parts.
if [ -z "${REDIS_URL:-}" ]; then
  if [ -n "${REDIS_HOST:-}" ]; then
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

# Altare terminates TLS/proxies in front of the container (like Laravel Cloud).
# Trust X-Forwarded-Host/Proto so TrustHosts accepts the public Altare domain.
export LARAVEL_CLOUD="${LARAVEL_CLOUD:-1}"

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
