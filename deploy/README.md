# Выкладка портфолио на свой сервер (Ubuntu + nginx)

Схема: браузер → nginx (порт 80/443) → ASP.NET на `127.0.0.1:5080`. Сайт и API на одном адресе.

| Что | Где на сервере |
|---|---|
| Программа сервера (заменяется при каждой выкладке) | `/opt/portfolio` |
| Данные: база, картинки, ключи cookie | `/var/lib/portfolio` (`portfolio.db`, `wwwroot/uploads`, `keys`) |
| Собранный фронтенд | `/var/www/portfolio/dist` |
| Секреты (логин, хэш пароля, секрет аналитики) | `/etc/portfolio/portfolio.env` |
| Резервные копии | `/var/backups/portfolio` |

Файлы в этой папке:
- `portfolio.service` — служба systemd;
- `portfolio.env.example` — образец файла секретов;
- `backup.sh` — ночные резервные копии;
- `nginx/portfolio-shared.conf`, `nginx/portfolio-common.conf` — общие части nginx;
- `nginx/portfolio-temp-http.conf` — пока нет домена (по IP, только http);
- `nginx/portfolio-https.conf` — с доменом и HTTPS.

Настройки рабочего сервера без секретов — `server/PortfolioApi/appsettings.Production.json` (попадает в publish сам).

---

## 0. Проверить сервер (сначала!)

```sh
lsb_release -a        # версия Ubuntu
nginx -v              # версия nginx
ldd --version | head -1   # версия glibc
```

.NET 9 официально работает на Ubuntu 22.04 и 24.04 (и на 20.04). На более старых (18.04, 16.04) .NET 9
может не запуститься (нужна новее glibc) — тогда пришлите вывод команд выше, подберём вариант
(обновление системы, Docker или сборка под старую систему).

## 1. Один раз: пользователь, папки, .NET, nginx

```sh
sudo apt update
sudo apt install nginx sqlite3

# Пользователь службы без входа в систему
sudo useradd --system --home /var/lib/portfolio --shell /usr/sbin/nologin portfolio

sudo mkdir -p /opt/portfolio /var/lib/portfolio/wwwroot/uploads /var/lib/portfolio/keys \
             /var/www/portfolio/dist /var/backups/portfolio /etc/portfolio /var/www/certbot
sudo chown -R portfolio:portfolio /var/lib/portfolio
sudo chmod 750 /var/lib/portfolio
sudo chmod 700 /var/lib/portfolio/keys
```

Среда выполнения ASP.NET Core 9 (не SDK). Если пакет есть в apt:

```sh
sudo apt install aspnetcore-runtime-9.0
```

Если нет (старая Ubuntu) — официальный скрипт Microsoft:

```sh
wget https://dot.net/v1/dotnet-install.sh
sudo bash dotnet-install.sh --channel 9.0 --runtime aspnetcore --install-dir /usr/share/dotnet
sudo ln -sf /usr/share/dotnet/dotnet /usr/bin/dotnet
dotnet --list-runtimes     # должна быть строка Microsoft.AspNetCore.App 9.0.x
```

Брандмауэр: снаружи открыты только SSH, 80 и 443 (порт 5080 и так слушает только 127.0.0.1):

```sh
sudo ufw allow OpenSSH && sudo ufw allow 80 && sudo ufw allow 443 && sudo ufw enable
```

## 2. Секреты

```sh
sudo install -m 600 -o root -g root portfolio.env.example /etc/portfolio/portfolio.env
sudo nano /etc/portfolio/portfolio.env
```

Хэш пароля делается на вашем компьютере: в папке сервера `dotnet run -- hash-password`.
`Analytics__HashSecret` — тот же, что сейчас у вас в `appsettings.json` (иначе уникальные посетители начнут считаться заново).

## 3. Сборка и выкладка (каждый раз)

На своём компьютере:

```sh
# Сервер (папка server/PortfolioApi)
dotnet publish -c Release -r linux-x64 --self-contained false -o publish

# Фронтенд (папка client) — БЕЗ VITE_API_URL: API на том же адресе
npx vite build
```

Копирование на сервер (пример через scp; `user@server` — ваш вход по SSH):

```sh
scp -r publish/* user@server:/tmp/portfolio-publish/
scp -r dist/* user@server:/tmp/portfolio-dist/
```

На сервере:

```sh
sudo systemctl stop portfolio            # при первой выкладке службы ещё нет — пропустить
sudo rsync -a --delete /tmp/portfolio-publish/ /opt/portfolio/
sudo rsync -a --delete /tmp/portfolio-dist/ /var/www/portfolio/dist/
sudo chown -R root:root /opt/portfolio /var/www/portfolio
sudo systemctl start portfolio
```

Первая выкладка — ещё служба:

```sh
sudo cp portfolio.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now portfolio
curl http://127.0.0.1:5080/health        # ответ "ok"
sudo journalctl -u portfolio -n 50       # лог, если что-то не так
```

Перенос текущих данных (один раз): с вашего компьютера скопировать `portfolio.db` (при ОСТАНОВЛЕННОМ локальном сервере,
вместе с `-wal`/`-shm`, если они есть) в `/var/lib/portfolio/` и папку `wwwroot/uploads/` в `/var/lib/portfolio/wwwroot/uploads/`,
затем `sudo chown -R portfolio:portfolio /var/lib/portfolio`.

## 4. nginx, пока нет домена

```sh
sudo cp nginx/portfolio-shared.conf /etc/nginx/conf.d/
sudo cp nginx/portfolio-common.conf /etc/nginx/snippets/
sudo cp nginx/portfolio-temp-http.conf /etc/nginx/sites-available/portfolio
sudo ln -sf /etc/nginx/sites-available/portfolio /etc/nginx/sites-enabled/portfolio
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Сайт открывается по `http://IP-сервера/`.

**Админка без домена — только через SSH-туннель.** По обычному http вход не работает (cookie входа передаётся
только по HTTPS, а пароль по http виден в сети). Туннель шифрует всё через SSH:

```sh
ssh -L 8080:127.0.0.1:80 user@server
```

и в браузере на своём компьютере: `http://localhost:8080/admin` (Chrome, Edge, Firefox считают localhost безопасным адресом).

## 5. Когда появится домен

1. У регистратора: записи A (и AAAA, если есть IPv6) для `example.com` и `www.example.com` → IP сервера.
2. Сертификат (certbot; на старой Ubuntu — через snap: `sudo snap install --classic certbot`):
   ```sh
   sudo certbot certonly --webroot -w /var/www/certbot -d example.com -d www.example.com
   ```
   Временный nginx (`portfolio-temp-http.conf`) уже отдаёт для этого `/.well-known/acme-challenge/`.
3. Заменить в `nginx/portfolio-https.conf` все `example.com` на домен и поставить его вместо временного:
   ```sh
   sudo cp nginx/portfolio-https.conf /etc/nginx/sites-available/portfolio
   sudo nginx -t && sudo systemctl reload nginx
   ```
4. В `appsettings.Production.json`: `"AllowedHosts": "example.com;www.example.com"`, при желании
   `Cors:AllowedOrigins` = `https://example.com`, `https://www.example.com`. Выложить сервер заново.
5. Продление сертификата certbot делает сам; после продления nginx нужно перечитать:
   `echo 'deploy-hook = systemctl reload nginx' | sudo tee -a /etc/letsencrypt/cli.ini`

## 6. Резервные копии

```sh
sudo install -m 750 backup.sh /usr/local/bin/portfolio-backup
echo '30 3 * * * root /usr/local/bin/portfolio-backup' | sudo tee /etc/cron.d/portfolio-backup
sudo /usr/local/bin/portfolio-backup && ls -lh /var/backups/portfolio
```

Копии на том же сервере не спасут, если сломается сам сервер. Раз в неделю забирайте их к себе
(с вашего компьютера): `scp user@server:/var/backups/portfolio/* ./portfolio-backups/`
(папка `/var/backups/portfolio` доступна только root — для этого дайте своему пользователю права на чтение
или забирайте через `sudo` на сервере в свою домашнюю папку).

Восстановление: остановить службу, `gunzip` нужную копию базы в `/var/lib/portfolio/portfolio.db`
(старые `portfolio.db-wal`/`-shm` удалить), распаковать `uploads-….tar.gz` в `/var/lib/portfolio/wwwroot/`,
`chown -R portfolio:portfolio /var/lib/portfolio`, запустить службу.

## 7. Если поменяли встроенный `<script>` в index.html

Хэш в CSP (`nginx/portfolio-common.conf`, `script-src 'sha256-…'`) нужно пересчитать. В папке фронтенда после сборки:

```sh
node -e "const h=require('fs').readFileSync('dist/index.html','utf8').match(/<script>([\s\S]*?)<\/script>/)[1];console.log('sha256-'+require('crypto').createHash('sha256').update(h).digest('base64'))"
```

После выкладки откройте консоль браузера (F12): сообщений «Content Security Policy» быть не должно.

## Полезные настройки (appsettings.Production.json или portfolio.env)

- `Auth:SessionVersion` (увеличивать на 1) — закрыть все входы в админку (например, если ноутбук украли).
  В `/opt/portfolio/appsettings.Production.json` действует сразу; в `portfolio.env` (`Auth__SessionVersion=1`) — после
  `sudo systemctl restart portfolio`.
- `Analytics:RetentionDays` — сколько дней хранить визиты (395 по умолчанию, 0 — всегда).
- `Auth:IdleHours` / `Auth:MaxDays` — выход по простою (24 ч) и предельный срок входа (7 дней).
