# Despliegue en Windows Server (IIS)

IIS recibe el HTTPS y reenvía todo a `next start`, que corre como servicio de Windows con NSSM.
Antes de empezar, leer [README.md](README.md): variables de entorno, certificado, kioskos y
validación son comunes a las dos variantes.

Rutas de ejemplo usadas en esta guía (ajustarlas si se eligen otras):

| Qué | Ruta |
|---|---|
| Proyecto | `C:\Apps\medicion-tiempos` |
| Sitio de IIS (solo el `web.config`) | `C:\inetpub\medicion-tiempos` |
| Logs del servicio | `C:\Apps\logs` |

Evitar `C:\temp`: algunas limpiezas automáticas de Windows la vacían.

## 1. Instalar lo necesario

- **Rol de IIS** (Administrador del servidor → Agregar roles → Servidor web (IIS)).
- [URL Rewrite 2.1](https://www.iis.net/downloads/microsoft/url-rewrite) y
  [Application Request Routing 3.0](https://www.iis.net/downloads/microsoft/application-request-routing).
  Después, en PowerShell como administrador: `iisreset` (y cerrar y abrir el Administrador de IIS).
- **Node.js 22 LTS** (instalador x64 de nodejs.org) y pnpm: `npm install -g pnpm@10`.
- **Git for Windows** (trae también OpenSSL en *Git Bash*).
- **Visual Studio Build Tools** con la carga *Desarrollo para el escritorio con C++* y Python 3.
  Solo se usan si `@tensorflow/tfjs-node` o `canvas` tienen que compilar.
- [NSSM 2.24](https://nssm.cc/download): descomprimir y copiar `win64\nssm.exe` a
  `C:\Windows\System32` (o agregar su carpeta al `PATH`).
- **sqlcmd**, si se van a usar los respaldos de la sección 7.

## 2. Instalar la aplicación

```powershell
cd C:\Apps
git clone <url-del-repositorio> medicion-tiempos
cd medicion-tiempos
pnpm install --frozen-lockfile
```

Comprobar que los binarios nativos cargan:

```powershell
node -e "require('@tensorflow/tfjs-node'); require('canvas'); console.log('OK')"
```

Si falla con `The specified module could not be found ... tfjs_binding.node`, copiar
`tensorflow.dll` de `node_modules\@tensorflow\tfjs-node\deps\lib\` a
`node_modules\@tensorflow\tfjs-node\lib\napi-v8\` y volver a probar. Hay que repetirlo después de
cada `pnpm install`.

Crear `C:\Apps\medicion-tiempos\.env` según [README.md](README.md#variables-de-entorno-env).
Generar `AUTH_SECRET` sin OpenSSL:

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Base de datos, primer administrador y compilación:

```powershell
pnpm exec prisma migrate deploy
pnpm exec prisma db seed
pnpm build
```

Prueba manual (detener con `Ctrl+C` antes de seguir):

```powershell
pnpm start -p 3000 -H 127.0.0.1
```

Abrir `http://127.0.0.1:3000/login` **en el mismo servidor**. Que cargue es suficiente; el login
completo se prueba ya con HTTPS.

## 3. Dejar la aplicación como servicio (NSSM)

En PowerShell **como administrador**:

```powershell
New-Item -ItemType Directory -Force C:\Apps\logs | Out-Null

nssm install medicion-tiempos "C:\Apps\medicion-tiempos\deploy\windows\start-medicion-tiempos.bat"
nssm set medicion-tiempos AppDirectory "C:\Apps\medicion-tiempos"
nssm set medicion-tiempos DisplayName "Medición de tiempos"
nssm set medicion-tiempos Description "Control de horas de practicantes (Next.js en 127.0.0.1:3000)"
nssm set medicion-tiempos Start SERVICE_AUTO_START
nssm set medicion-tiempos AppStdout "C:\Apps\logs\medicion-tiempos.log"
nssm set medicion-tiempos AppStderr "C:\Apps\logs\medicion-tiempos.log"
nssm set medicion-tiempos AppRotateFiles 1
nssm set medicion-tiempos AppRotateBytes 10485760
nssm start medicion-tiempos
```

- [`start-medicion-tiempos.bat`](../../deploy/windows/start-medicion-tiempos.bat) se ubica solo en la
  carpeta del proyecto y arranca **un** proceso de Next. Si Node no está en
  `C:\Program Files\nodejs\`, ajustar la ruta dentro del `.bat`.
- `AppDirectory` debe ser la carpeta del proyecto: los modelos faciales se buscan en
  `public\models` a partir de ella.
- La cuenta por defecto es *Local System*. Para mayor aislamiento se puede usar una cuenta local
  sin privilegios con permiso de lectura y escritura sobre `C:\Apps\medicion-tiempos`
  (`nssm edit medicion-tiempos` → pestaña *Log on*).
- Comandos útiles: `nssm restart medicion-tiempos`, `nssm stop medicion-tiempos`,
  `nssm edit medicion-tiempos`. El estado también se ve en `services.msc`.

## 4. Configurar IIS como proxy

En PowerShell como administrador:

```powershell
$appcmd = "$env:windir\system32\inetsrv\appcmd.exe"

# Habilitar el proxy de ARR a nivel de servidor (timeout de 10 minutos) y reenviar la IP real
# del kiosko en X-Forwarded-For, sin el puerto: la aplicación reconoce cada kiosko por su IP.
& $appcmd set config -section:system.webServer/proxy /enabled:"True" /timeout:"00:10:00" /preserveHostHeader:"True" /xForwardedForHeaderName:"X-Forwarded-For" /includePortInXForwardedFor:"False" /commit:apphost

# Permitir que el web.config fije X-Forwarded-Proto
& $appcmd set config -section:system.webServer/rewrite/allowedServerVariables /+"[name='HTTP_X_FORWARDED_PROTO']" /commit:apphost
```

Lo mismo se puede hacer en el Administrador de IIS: servidor → *Application Request Routing
Cache* → *Server Proxy Settings* → *Enable proxy*, *Preserve client IP in the following header:*
`X-Forwarded-For` marcado y *Include TCP port from client IP* desmarcado (si quedara marcado, la
aplicación quita el puerto igual); y servidor → *URL Rewrite* → *View Server Variables* → *Add*
`HTTP_X_FORWARDED_PROTO`.

Si en *Configuración › Kioskos* todos los kioskos aparecen con la IP `127.0.0.1`, ARR no está
reenviando `X-Forwarded-For`: revisar este paso.

Crear la carpeta del sitio y copiar el `web.config`:

```powershell
New-Item -ItemType Directory -Force C:\inetpub\medicion-tiempos | Out-Null
Copy-Item C:\Apps\medicion-tiempos\deploy\windows\web.config C:\inetpub\medicion-tiempos\
```

El sitio apunta a esa carpeta vacía y no a la del proyecto: si una regla fallara, IIS no tendría
código ni `.env` que mostrar.

## 5. Certificado y sitio HTTPS

1. Generar `ca.pem`, `cert.pem` y `cert-key.pem` como indica
   [README.md](README.md#certificado-https-ca-interna) y empaquetarlos para IIS (en Git Bash; pide
   una contraseña de exportación):

   ```bash
   openssl pkcs12 -export -out servidor.pfx -inkey cert-key.pem -in cert.pem -certfile ca.pem
   ```

2. Administrador de IIS → servidor → *Server Certificates* → *Import* → `servidor.pfx`, almacén
   *Personal*.
3. Crear el sitio: *Sites* → *Add Website*:
   - Nombre: `medicion-tiempos`
   - Ruta física: `C:\inetpub\medicion-tiempos`
   - Enlace: `https`, puerto `443`, nombre de host `tiempos.fundacion.local`, certificado el que se
     importó.
4. Agregar un segundo enlace `http`, puerto `80`, mismo nombre de host. El `web.config` lo
   redirige a HTTPS.
5. *Application Pools* → `medicion-tiempos` → *.NET CLR version*: **No Managed Code**.
6. Abrir el puerto en el firewall (el 3000 no se abre):

   ```powershell
   New-NetFirewallRule -DisplayName "Medicion de tiempos HTTPS" -Direction Inbound -Protocol TCP -LocalPort 443 -Action Allow
   New-NetFirewallRule -DisplayName "Medicion de tiempos HTTP" -Direction Inbound -Protocol TCP -LocalPort 80 -Action Allow
   ```

7. En el servidor también hay que confiar en la CA para probar desde ahí:
   `Import-Certificate -FilePath ca.pem -CertStoreLocation Cert:\LocalMachine\Root`.

Seguir con [Preparar cada PC kiosko](README.md#preparar-cada-pc-kiosko) y la
[validación](README.md#validación-después-del-despliegue).

## 6. Diferencias con la guía de MAT Pick

| MAT Pick | Aquí | Por qué |
|---|---|---|
| Reglas de WebSocket y `api1`/`api2` | Una sola regla hacia Next | No hay WebSockets ni backends aparte |
| Regla de salida `SameSite=None` | No se usa | Las cookies de NextAuth ya salen seguras con `AUTH_URL` en `https` |
| `NODE_TLS_REJECT_UNAUTHORIZED=0` | No se usa | Desactivaría la verificación de certificados de todo Node, incluido el SMTP |
| `.env.production` | `.env` | El seed lee `.env` |
| `npm install` | `pnpm install --frozen-lockfile` | El lockfile es de pnpm |
| Sitio en la carpeta del proyecto | Carpeta vacía con el `web.config` | IIS no puede exponer el código ni el `.env` |
| Ajustes del registro para cabeceras grandes | Solo si aparece el error | Las cookies de esta app son pequeñas |

## 7. Copias de seguridad

[`deploy/windows/backup-bd.ps1`](../../deploy/windows/backup-bd.ps1) hace un `BACKUP DATABASE` con
sqlcmd y borra los respaldos de más de 30 días. Programarlo en el *Programador de tareas*
(diario, de madrugada) con:

```
Programa:   powershell.exe
Argumentos: -NoProfile -ExecutionPolicy Bypass -File C:\Apps\medicion-tiempos\deploy\windows\backup-bd.ps1 -Servidor SERVIDOR-BD -Carpeta D:\Backups\medicion-tiempos
```

La cuenta de la tarea necesita permiso de respaldo sobre la base, y la carpeta es una ruta **del
equipo donde corre SQL Server**. Probar una restauración en una base de prueba al menos una vez.

## 8. Problemas comunes en IIS

- **502.3 Bad Gateway:** el servicio no está corriendo o no escucha en `127.0.0.1:3000`. Revisar
  `services.msc` y `C:\Apps\logs\medicion-tiempos.log`.
- **500.50 al cargar cualquier página:** falta permitir `HTTP_X_FORWARDED_PROTO` (sección 4).
- **404 de IIS en todas las rutas:** URL Rewrite o ARR no quedaron instalados, o falta el
  `iisreset` posterior.
- **Las pantallas con carga aparecen de golpe:** ARR acumula la respuesta antes de enviarla. Bajar
  *Response buffer threshold* a `0` en *Server Proxy Settings*. Es solo cosmético.
- **400 *Request Header Too Long*:** aplicar los ajustes de registro `MaxRequestBytes` y
  `MaxFieldLength` de la guía de MAT Pick y reiniciar `http` e IIS.
