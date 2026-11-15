# Despliegue en la red de la fundación

Guía para instalar Medición de tiempos en el servidor de la fundación y dejar los PCs kiosko
listos para marcar. Hay dos variantes del servidor; esta página reúne lo que es igual en ambas.

| Servidor | Proxy HTTPS | Servicio | Guía |
|---|---|---|---|
| Windows Server | IIS + ARR + URL Rewrite | NSSM | [windows.md](windows.md) |
| Linux (Ubuntu Server LTS) | nginx | systemd | [linux.md](linux.md) |

La variante Windows sigue el mismo esquema que el despliegue de MAT Pick en IIS, simplificado:
esta aplicación no tiene WebSockets ni backends aparte.

## Arquitectura

```
PC kiosko (Edge/Chrome) ──HTTPS 443──▶ Proxy (IIS o nginx) ──HTTP──▶ next start (127.0.0.1:3000)
                                       certificado de la CA interna         │
                                                                             ▼
                                                                     SQL Server de la fundación
```

- **El proxy es el único que escucha en la red** (puerto 443). Next corre en `127.0.0.1:3000`, que
  no se puede alcanzar desde otro equipo.
- **HTTPS no es opcional:** el navegador solo deja usar la cámara en un contexto seguro. Sin un
  certificado en el que confíen los kioskos, el reconocimiento facial no arranca.
- **Un solo proceso de Next.** El envío masivo de carnets corre dentro del mismo proceso
  (`src/instrumentation.ts`). Dos procesos tomarían el mismo lote. No usar iisnode, PM2 en modo
  cluster ni varias réplicas.

## Qué pedirle a IT antes de empezar

- [ ] Servidor con IP fija (Windows Server con IIS, o Ubuntu Server LTS).
- [ ] Un nombre en el DNS interno para la aplicación, por ejemplo `tiempos.fundacion.local`.
      Sin DNS se puede usar el archivo `hosts` de cada kiosko o entrar por IP.
- [ ] Una base de datos en SQL Server y un usuario SQL con permiso `db_owner` **solo sobre esa
      base** (las migraciones crean tablas). No usar `sa`.
- [ ] Puerto 443 abierto hacia el servidor desde la red de los kioskos.
- [ ] Salida a internet del servidor **durante la instalación** hacia `registry.npmjs.org`,
      `cdn.sheetjs.com` (SheetJS), `storage.googleapis.com` (TensorFlow) y `github.com`
      (binarios de `canvas`). Si no es posible, preparar la carpeta en otro equipo con el mismo
      sistema operativo y la misma versión de Node, y copiarla.
- [ ] Servidor SMTP para el envío de carnets y su límite de envíos por hora.
- [ ] Permisos de administrador en los PCs kiosko (para instalar el certificado).
- [ ] Una IP fija o una reserva en el DHCP para cada PC kiosko: la aplicación reconoce cada kiosko
      por su IP.

## Versiones

| Herramienta | Versión | Notas |
|---|---|---|
| Node.js | 22 LTS | Next 16 exige ≥ 20.9. Node 20 ya no recibe parches de seguridad; usar la misma versión mayor en desarrollo y en producción. |
| pnpm | 10.x | No usar npm: el lockfile es `pnpm-lock.yaml`. |
| SQL Server | 2019 o 2022 | Express sirve para este volumen. |

`@tensorflow/tfjs-node` y `canvas` son binarios nativos. Antes de dar por buena una versión de
Node, comprobar en el servidor que cargan (paso 2 de cada guía).

## Variables de entorno (`.env`)

En producción el archivo se llama `.env`, no `.env.production`: `prisma db seed` lo carga con
`process.loadEnvFile(".env")`, y `next start` también lo lee.

```bash
# Cadena de conexión de Prisma a SQL Server
DATABASE_URL="sqlserver://SERVIDOR-BD:1433;database=medicion_tiempos;user=medicion_app;password=CAMBIAR;encrypt=true;trustServerCertificate=true"

# Secreto de NextAuth: openssl rand -base64 32
# NO cambiarlo después: con él se cifra la contraseña SMTP guardada en Configuración.
AUTH_SECRET="CAMBIAR"

# URL pública exacta por la que entran los navegadores (sin barra final, sin /api/auth).
# Detrás del proxy, NextAuth arma con ella los redireccionamientos y decide si la cookie es segura.
AUTH_URL="https://tiempos.fundacion.local"

# Primer administrador (lo crea `prisma db seed`; si ya existe, no hace nada)
SEED_ADMIN_EMAIL="coordinacion@fundacion.org"
SEED_ADMIN_PASSWORD="CAMBIAR"
SEED_ADMIN_NOMBRE="Coordinación"
```

- `SA_PASSWORD` solo lo usa el `docker-compose.yml` de desarrollo; aquí no hace falta.
- **Nunca** definir `MAIL_TRANSPORT` en producción: es solo para las pruebas e2e.
- No definir `NODE_ENV` como variable del sistema: `pnpm install` dejaría de instalar las
  dependencias de desarrollo, y `prisma` y `tsx` (migraciones y seed) son de desarrollo.
  `next build` y `next start` ya fijan `production` por su cuenta.
- El `.env` tiene secretos: solo lo pueden leer el administrador y la cuenta del servicio. No
  copiar sus valores en documentos ni en chats.

## Certificado HTTPS (CA interna)

Se crea una autoridad de certificación (CA) propia y, con ella, el certificado del servidor. **En
los kioskos se instala solo la CA**: renovar el certificado del servidor no obliga a tocar los
kioskos mientras la CA siga vigente.

Con OpenSSL (en Windows viene con Git for Windows: abrir *Git Bash*), en una carpeta protegida:

```bash
# 1. CA: llave (pide una contraseña; guardarla en un gestor de contraseñas, no en un documento)
openssl genrsa -aes256 -out ca-key.pem 4096
#    Certificado de la CA, 10 años
openssl req -new -x509 -sha256 -days 3650 -key ca-key.pem -out ca.pem \
  -subj "/CN=CA interna de la fundacion"

# 2. Certificado del servidor
openssl genrsa -out cert-key.pem 4096
openssl req -new -sha256 -subj "/CN=tiempos.fundacion.local" -key cert-key.pem -out cert.csr

#    Nombres válidos: el DNS y la IP fija del servidor (ajustar los dos)
printf "subjectAltName=DNS:tiempos.fundacion.local,IP:192.168.1.10\nextendedKeyUsage=serverAuth\n" > extfile.cnf

#    Firmado por la CA, 825 días
openssl x509 -req -sha256 -days 825 -in cert.csr -CA ca.pem -CAkey ca-key.pem \
  -out cert.pem -extfile extfile.cnf -CAcreateserial

# 3. Verificar
openssl verify -CAfile ca.pem -verbose cert.pem
```

- Si se crea `extfile.cnf` desde PowerShell 5 con `echo`, queda en UTF-16 y OpenSSL no lo lee.
  Usar Git Bash, o `Set-Content extfile.cnf -Encoding ascii`.
- `ca-key.pem` es la llave que firma todo: guardarla fuera del servidor y con copia segura.
- Poner en el calendario la fecha de vencimiento del certificado del servidor. Si vence, la cámara
  deja de funcionar en **todos** los kioskos a la vez.

Cada guía explica cómo cargar `cert.pem` + `cert-key.pem` en su proxy.

## Preparar cada PC kiosko

Los kioskos son PCs con Windows y webcam. En una consola de PowerShell **como administrador**:

1. **Confiar en la CA** (copiar antes `ca.pem` al equipo):

   ```powershell
   Import-Certificate -FilePath "ca.pem" -CertStoreLocation Cert:\LocalMachine\Root
   ```

   Edge y Chrome usan este almacén. Firefox tiene uno propio: no usarlo en los kioskos.

2. **Nombre del servidor**, solo si IT no lo agregó al DNS: añadir al archivo
   `C:\Windows\System32\drivers\etc\hosts` la línea `192.168.1.10  tiempos.fundacion.local`.

3. **Permiso de cámara sin preguntar** para el sitio (política de Edge; para Chrome, la ruta es
   `HKLM:\SOFTWARE\Policies\Google\Chrome\VideoCaptureAllowedUrls`):

   ```powershell
   $ruta = "HKLM:\SOFTWARE\Policies\Microsoft\Edge\VideoCaptureAllowedUrls"
   New-Item -Path $ruta -Force | Out-Null
   New-ItemProperty -Path $ruta -Name "1" -Value "https://tiempos.fundacion.local" -PropertyType String -Force
   ```

4. **Arranque en modo kiosko:** un acceso directo en la carpeta de inicio común
   (`Win + R` → `shell:common startup`) con este destino:

   ```
   "C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --kiosk https://tiempos.fundacion.local/marcacion --edge-kiosk-type=fullscreen --no-first-run
   ```

5. **Comprobar:** al abrir `https://tiempos.fundacion.local/marcacion` aparece el candado, no hay
   advertencia de certificado y la cámara se enciende sola.

6. **Registrarlo:** con el kiosko abierto, entrar a *Configuración › Kioskos* desde otro equipo.
   El kiosko aparece solo, «sin registrar», con su IP. Asignarle número y sede. Desde entonces su
   pantalla muestra, por ejemplo, «SEDE CENTRO · PUNTO 2».

El servidor reconoce cada kiosko **por su IP**, así que cada PC kiosko necesita una IP fija o una
reserva en el DHCP. Si un kiosko cambia de IP, aparece como un kiosko nuevo «sin registrar». Un
kiosko sin registrar marca igual; Configuración avisa que hay kioskos por registrar.

## Validación después del despliegue

1. **HTTPS:** desde el servidor y desde un kiosko, `https://tiempos.fundacion.local/login` muestra
   el candado sin advertencias.
2. **Login:** entrar como administrador. La barra de direcciones debe quedarse en
   `https://tiempos.fundacion.local/...`. Si salta a `http://` o a `localhost:3000`, revisar
   `AUTH_URL`.
3. **Marcación:** en un kiosko, marcar entrada con un usuario de prueba enrolado y verla en
   *Marcaciones de hoy*. Probar también el QR del carnet.
4. **Correo:** guardar el SMTP en *Configuración* y enviar el carnet a un usuario de prueba.
5. **Importación:** importar un Excel pequeño de prueba.
6. **Reinicio:** reiniciar el servicio y luego el servidor completo; la aplicación debe volver sola.
7. **Aislamiento:** desde otro equipo, `http://IP-DEL-SERVIDOR:3000` **no** debe responder.
8. **Kioskos:** en *Configuración › Kioskos* cada kiosko sale con **su** IP. Si todos aparecen como
   `127.0.0.1` o `::1`, el proxy no está reenviando `X-Forwarded-For` (ver la guía del sistema).

## Actualizar a una versión nueva

Fuera del horario de marcación, porque la aplicación queda unos minutos fuera de línea:

1. Copia de seguridad de la base (ver la guía del sistema operativo).
2. Detener el servicio.
3. `git pull` (o copiar la versión nueva sobre la carpeta, conservando `.env`).
4. `pnpm install --frozen-lockfile`
5. `pnpm exec prisma migrate deploy`
6. `pnpm build`
7. Iniciar el servicio y repetir los pasos 1–3 de la validación.

No compilar con el servicio corriendo: `pnpm build` reescribe `.next` mientras el proceso lo usa.

## Copias de seguridad

Lo que no se puede perder es la **base de datos**: ahí están las marcaciones y, con ellas, las
horas de cada practicante. Si la base vive en un SQL Server que IT ya respalda, basta con confirmar
que esta base está incluida. Si no, cada guía trae un script diario.

| Qué | Frecuencia |
|---|---|
| Base de datos | Diaria (30 días de retención) |
| `.env` | Al cambiarlo, en un lugar seguro |
| `ca-key.pem`, `ca.pem` y la contraseña de la CA | Una vez, fuera del servidor |
| Configuración del proxy (`web.config` o el sitio de nginx) | Al cambiarla |

## Problemas comunes

- **La cámara no arranca en un kiosko:** el sitio no es seguro para ese navegador. Revisar que
  aparezca el candado (CA instalada en `LocalMachine\Root`), que la URL use el nombre que está en
  el certificado y que el certificado no haya vencido.
- **El login vuelve a la pantalla de entrada o salta a `http://`:** `AUTH_URL` no coincide con la
  URL por la que se entra.
- **Error de `tfjs_binding.node` al arrancar:** el binario nativo de TensorFlow no cargó. Ver el
  paso 2 de la guía del sistema operativo.
- **El reconocimiento facial falla en el servidor pero la página carga:** el servicio arrancó en
  otra carpeta. Los modelos se buscan en `public/models` a partir del directorio de trabajo
  (`src/lib/server/faceEngine.ts`).
- **Los carnets no salen:** revisar la configuración SMTP y que la red deje salir al servidor de
  correo (puertos 587 o 465).
