# Despliegue en Linux (nginx + systemd)

nginx recibe el HTTPS y reenvía todo a `next start`, que corre como servicio de systemd. Antes de
empezar, leer [README.md](README.md): variables de entorno, certificado, kioskos y validación son
comunes a las dos variantes.

Probado como referencia sobre Ubuntu Server LTS. Rutas usadas en esta guía:

| Qué | Ruta |
|---|---|
| Proyecto | `/opt/medicion-tiempos` |
| Certificados de nginx | `/etc/nginx/ssl/medicion-tiempos/` |
| Usuario del servicio | `medicion` (sin acceso por consola, home en `/var/lib/medicion`) |

## 1. Instalar lo necesario

```bash
sudo apt-get update
sudo apt-get install -y git nginx curl ca-certificates \
  build-essential python3 pkg-config \
  libcairo2-dev libpango1.0-dev libjpeg-dev libgif-dev librsvg2-dev

# Node.js 22 LTS (repositorio de NodeSource) y pnpm
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt-get install -y nodejs
sudo npm install -g pnpm@10
```

Las librerías `lib*-dev` son las de `canvas` (las mismas del README de desarrollo). Para los
respaldos de la sección 6 hace falta además `sqlcmd` (paquete `mssql-tools18` del repositorio de
Microsoft, o `go-sqlcmd`).

Si SQL Server se instala en este mismo equipo y no en los servidores de la fundación, usar una
versión de Ubuntu que Microsoft soporte para SQL Server.

## 2. Instalar la aplicación

```bash
# Usuario del servicio: su home (caché de pnpm) queda fuera de la carpeta del proyecto
sudo useradd --system --create-home --home-dir /var/lib/medicion --shell /usr/sbin/nologin medicion
sudo git clone <url-del-repositorio> /opt/medicion-tiempos
sudo chown -R medicion:medicion /opt/medicion-tiempos
cd /opt/medicion-tiempos
sudo -u medicion pnpm install --frozen-lockfile
```

Comprobar que los binarios nativos cargan:

```bash
sudo -u medicion node -e "require('@tensorflow/tfjs-node'); require('canvas'); console.log('OK')"
```

Crear `/opt/medicion-tiempos/.env` según [README.md](README.md#variables-de-entorno-env) y dejarlo
legible solo por el servicio:

```bash
sudo -u medicion nano /opt/medicion-tiempos/.env
sudo chmod 600 /opt/medicion-tiempos/.env
```

Base de datos, primer administrador y compilación:

```bash
sudo -u medicion pnpm exec prisma migrate deploy
sudo -u medicion pnpm exec prisma db seed
sudo -u medicion pnpm build
```

## 3. Servicio de systemd

```bash
sudo cp deploy/linux/medicion-tiempos.service /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now medicion-tiempos
systemctl status medicion-tiempos
curl -sI http://127.0.0.1:3000/login | head -1   # debe responder HTTP/1.1 200
```

[`medicion-tiempos.service`](../../deploy/linux/medicion-tiempos.service) arranca **un** proceso de
Next en `127.0.0.1:3000` con la carpeta del proyecto como directorio de trabajo (de ahí salen los
modelos faciales) y lo reinicia si se cae.

- Logs: `journalctl -u medicion-tiempos -f`
- Reiniciar: `sudo systemctl restart medicion-tiempos`
- Si `node` no está en `/usr/bin/node` (`which node`), ajustar `ExecStart`.

## 4. Certificado y nginx

Generar `ca.pem`, `cert.pem` y `cert-key.pem` como indica
[README.md](README.md#certificado-https-ca-interna). Luego:

```bash
sudo mkdir -p /etc/nginx/ssl/medicion-tiempos
cat cert.pem ca.pem | sudo tee /etc/nginx/ssl/medicion-tiempos/fullchain.pem > /dev/null
sudo cp cert-key.pem /etc/nginx/ssl/medicion-tiempos/
sudo chmod 600 /etc/nginx/ssl/medicion-tiempos/cert-key.pem

sudo cp deploy/linux/nginx.conf /etc/nginx/sites-available/medicion-tiempos
sudo ln -s /etc/nginx/sites-available/medicion-tiempos /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

Ajustar `server_name` en el sitio al nombre del DNS interno: el mismo de `AUTH_URL` y del
certificado. [`nginx.conf`](../../deploy/linux/nginx.conf) ya envía `X-Forwarded-Proto`,
redirige `http` a `https` y desactiva el buffer para que las pantallas con carga progresiva se
vean al instante.

Firewall (el 3000 no se abre):

```bash
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
```

Para probar desde el propio servidor, confiar también en la CA:

```bash
sudo cp ca.pem /usr/local/share/ca-certificates/ca-interna-fundacion.crt
sudo update-ca-certificates
curl -sI https://tiempos.fundacion.local/login | head -1
```

Seguir con [Preparar cada PC kiosko](README.md#preparar-cada-pc-kiosko) (los kioskos siguen siendo
Windows) y la [validación](README.md#validación-después-del-despliegue).

## 5. Actualizar a una versión nueva

Los pasos son los de [README.md](README.md#actualizar-a-una-versión-nueva). En Linux:

```bash
sudo systemctl stop medicion-tiempos
cd /opt/medicion-tiempos
sudo -u medicion git pull
sudo -u medicion pnpm install --frozen-lockfile
sudo -u medicion pnpm exec prisma migrate deploy
sudo -u medicion pnpm build
sudo systemctl start medicion-tiempos
```

## 6. Copias de seguridad

[`deploy/linux/backup-bd.sh`](../../deploy/linux/backup-bd.sh) hace un `BACKUP DATABASE` con sqlcmd
y, si SQL Server corre en este equipo, borra los respaldos de más de 30 días.

```bash
sudo install -m 750 deploy/linux/backup-bd.sh /usr/local/bin/backup-medicion-tiempos
sudo install -m 600 /dev/null /etc/medicion-tiempos-backup.env
echo 'SQLCMDPASSWORD=CAMBIAR' | sudo tee /etc/medicion-tiempos-backup.env > /dev/null
```

Programarlo a diario a las 2:00 con `sudo crontab -e`:

```
0 2 * * * set -a; . /etc/medicion-tiempos-backup.env; set +a; SERVIDOR=SERVIDOR-BD /usr/local/bin/backup-medicion-tiempos >> /var/log/backup-medicion-tiempos.log 2>&1
```

El usuario `medicion_backup` necesita el rol `db_backupoperator` sobre la base, y `CARPETA` es una
ruta **del equipo donde corre SQL Server**. Probar una restauración en una base de prueba al menos
una vez.

## 7. Problemas comunes en Linux

- **502 Bad Gateway:** el servicio no está corriendo. `systemctl status medicion-tiempos` y
  `journalctl -u medicion-tiempos -n 100`.
- **`EACCES` al compilar o al arrancar:** algún archivo quedó de `root` por correr un comando sin
  `sudo -u medicion`. Corregir con `sudo chown -R medicion:medicion /opt/medicion-tiempos`.
- **`nginx -t` falla con el certificado:** revisar rutas y que `fullchain.pem` tenga primero
  `cert.pem` y después `ca.pem`.
