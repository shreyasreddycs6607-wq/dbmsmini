#!/bin/bash
# Container start: MariaDB on localhost only, sample data on first run, then the app.
set -euo pipefail
# Never fall back to the default PIN on a public site: without VENDOR_PIN, staff sign-in stays locked.
if [ -z "${VENDOR_PIN:-}" ]; then
  echo "VENDOR_PIN is not set: staff sign-in is locked until you add it."
  VENDOR_PIN=$(node -p "require('crypto').randomBytes(24).toString('hex')"); export VENDOR_PIN
fi
export DB_HOST=127.0.0.1 DB_PORT=3306 DB_USER=canteen DB_NAME=canteen_db
DB_PASSWORD=$(node -p "require('crypto').randomBytes(24).toString('hex')"); export DB_PASSWORD

install -d -o mysql -g mysql /run/mysqld
mariadbd --user=mysql --bind-address=127.0.0.1 --innodb-buffer-pool-size=64M --max-connections=30 &
for _ in {1..60}; do mariadb-admin ping --silent 2>/dev/null && break; sleep 1; done
mariadb -e "CREATE OR REPLACE USER canteen@'127.0.0.1' IDENTIFIED BY '$DB_PASSWORD'; GRANT ALL ON canteen_db.* TO canteen@'127.0.0.1';"
[ -d /var/lib/mysql/canteen_db ] || npm run setup --prefix backend
exec node backend/server.js
