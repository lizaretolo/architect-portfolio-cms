#!/bin/sh
# Резервная копия портфолио: база (безопасно, даже пока сервер работает) + загруженные картинки.
# Установка (один раз):
#   sudo apt install sqlite3
#   sudo install -m 750 backup.sh /usr/local/bin/portfolio-backup
#   echo '30 3 * * * root /usr/local/bin/portfolio-backup' | sudo tee /etc/cron.d/portfolio-backup
# Проверка вручную: sudo /usr/local/bin/portfolio-backup && ls -lh /var/backups/portfolio
#
# Что НЕ копируется:
#   - /uploads/sizes/ — уменьшенные копии, сервер создаст их заново;
#   - ключи cookie (/var/lib/portfolio/keys) — по ним можно подделать вход; без них просто нужно войти заново;
#   - /etc/portfolio/portfolio.env — секреты храните отдельно (например, в менеджере паролей).
set -eu

DATA=/var/lib/portfolio
DEST=/var/backups/portfolio
KEEP_DAYS=14
STAMP=$(date +%Y-%m-%d_%H%M)

umask 077                      # копии читает только root: в базе история сайта и аналитика
mkdir -p "$DEST"

# 1. База: .backup делает целую копию даже во время записи (просто скопировать файл с -wal нельзя)
DB="$DEST/portfolio-$STAMP.db"
sqlite3 "$DATA/portfolio.db" ".backup '$DB'"

# 2. Проверка, что копия не битая
if [ "$(sqlite3 "$DB" 'PRAGMA integrity_check;')" != "ok" ]; then
    echo "portfolio-backup: integrity check FAILED for $DB" >&2
    exit 1
fi
gzip -f "$DB"

# 3. Картинки (без уменьшенных копий)
tar -czf "$DEST/uploads-$STAMP.tar.gz" -C "$DATA/wwwroot" --exclude='uploads/sizes' uploads

# 4. Старые копии удаляем
find "$DEST" -name 'portfolio-*.db.gz'   -mtime +"$KEEP_DAYS" -delete
find "$DEST" -name 'uploads-*.tar.gz'    -mtime +"$KEEP_DAYS" -delete

echo "portfolio-backup: ok ($STAMP)"
