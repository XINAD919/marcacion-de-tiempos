<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# AGENTS.md

Este archivo se debe mantener actualizado a medida
que se tomen nuevas decisiones técnicas o cambien los requisitos.

## Contexto del proyecto

Proyecto de práctica universitaria para una fundación (ONG). La fundación gestiona
aproximadamente **2.700 practicantes** (estudiantes de escuelas y universidades) y actualmente
lleva el control de sus horas de práctica en **papel + un Excel en Drive**, un proceso manual,
lento y sin trazabilidad confiable.

El proyecto reemplaza ese proceso por una **aplicación web interna** de control de tiempos con
**reconocimiento facial** como método principal de marcación (definido junto con la usuaria/cliente
tras reunión de descubrimiento), con **QR del carnet estudiantil** como método de respaldo si el
reconocimiento facial falla.

### Restricciones de contexto real (no negociables)

- Los estudiantes **no tienen ni tendrán acceso** a la red interna de la fundación desde sus
  propios dispositivos. Toda marcación se hace desde PCs que la fundación dispone físicamente
  ("kioskos"), cada uno con su propia cámara web.
- La aplicación se despliega en **un único PC/servidor dentro de la red interna** de la fundación;
  los demás PCs de marcación la consumen por red interna (no hay acceso público a internet).
- SQL Server puede alojarse en los servidores propios de la fundación.
- Se descartó el uso de un huellero USB existente (antiguo, requeriría SDK/servicio nativo por PC)
  a favor de reconocimiento facial vía navegador, que no requiere instalación nativa por equipo.
- La aplicación debe soportar **crecimiento indefinido de usuarios** — no debe requerir eliminar
  usuarios para poder registrar nuevos.
- Excel de Drive se **migra completamente** a la base de datos y se deprecia como fuente de verdad
  (acordado con la cliente, condición: sin doble digitación de datos).
- Existe un CRM en la fundación con algunos datos de estudiantes — no explorado en detalle aún,
  posible integración futura pendiente de definir.

## Stack técnico

- **Frontend/Backend:** Next.js (App Router), TypeScript
- **Componentes UI:** shadcn/ui + Tailwind CSS (estándar desde el módulo de login/administradores).
  Los tokens de "Imagen de marca y sistema de diseño" están cableados en `src/app/globals.css`:
  las variables semánticas de shadcn (`--primary`, `--border`, `--sidebar`…) apuntan a ellos, y
  además existen utilidades directas (`bg-navy`, `text-brand-red-ink`, `bg-brand-green`,
  `bg-bone-2`, `bg-row-alt`, `animate-scanpulse`…). Usar esas utilidades, nunca hex sueltos.
  `Badge` trae las variantes `activo` / `inactivo` / `sin-rostro` y `Button` la variante `success`
  (exportar). No hay modo oscuro: la marca no lo define.
- **Manejo de estado:** Zustand
- **Base de datos:** SQL Server
- **Reconocimiento facial:** por definir entre `face-api.js` (100% cliente, sin backend adicional,
  MVP recomendado para el alcance de la práctica) o InsightFace/ArcFace vía microservicio FastAPI
  (mayor precisión, camino de evolución a futuro)
- **Autenticación (admin):** NextAuth.js
- **Importación de datos:** SheetJS (`xlsx`) para migración e importación desde Excel. Se instala
  desde el CDN oficial (`https://cdn.sheetjs.com/xlsx-0.20.3/...`), no desde npm: la versión de
  npm quedó en 0.18.5 con vulnerabilidades conocidas. Los CSV se decodifican a mano (UTF-8 o
  Windows-1252) antes de pasarlos a SheetJS; ver `src/lib/server/excel.ts`.
- **Correo:** `nodemailer` con el SMTP que se configura en Configuración (tabla
  `configuracion_smtp`, no variables de entorno). La contraseña se guarda cifrada (AES-256-GCM,
  clave derivada de `AUTH_SECRET`, ver `src/lib/server/secretBox.ts`): si `AUTH_SECRET` cambia,
  hay que volver a escribirla. Los errores de nodemailer se traducen con `describeMailError`.
  El envío masivo de carnets lo procesa un trabajador en segundo plano que arranca
  `src/instrumentation.ts` (un bucle por proceso, un paso cada 5 s; ver
  `src/lib/server/envioCarnetsWorker.ts`). Variable `MAIL_TRANSPORT=json`: solo fuera de
  producción, arma el correo sin enviarlo a ningún SMTP; la usan los e2e (`playwright.config.ts`).
- **CI:** GitHub Actions (`.github/workflows/ci.yml`) en cada PR y en `main`, con SQL Server
  2022 como servicio: un job corre `next typegen` + `tsc`, ESLint y Vitest; otro, Playwright. La
  preparación común (pnpm, `.env`, migraciones, seed) vive en `.github/actions/preparar`. `tsc`
  necesita `next typegen` antes (tipos globales `PageProps`, `LayoutProps`, `RouteContext`).
- **Fechas en la interfaz:** `react-day-picker` (calendario de `DatePicker` / `DateRangePicker`).
- **Carnet virtual:** QR generado con `qrcode` en el servidor y leído en el kiosko con `jsqr`
  sobre los cuadros de la misma webcam (sin lector USB).
- **Despliegue:** reverse proxy con HTTPS interno (certificado propio de una CA interna creada con
  OpenSSL) dentro de la red de la fundación — requisito crítico, ver sección de arquitectura. Guías
  en `docs/despliegue/`: Windows Server (IIS + ARR + URL Rewrite, servicio con NSSM, mismo esquema
  que MAT Pick) o Linux (nginx + systemd); archivos de ejemplo en `deploy/`. En producción va
  `AUTH_URL` con la URL pública HTTPS (sin ella, NextAuth arma los redireccionamientos con lo que
  le llega del proxy) y el archivo es `.env`, porque el seed lo carga por nombre.

## Arquitectura

```
┌─────────────────────────────────────────────────────────┐
│              Servidor (PC de la fundación)                │
│                                                             │
│  Reverse proxy (HTTPS con CA interna)                      │
│         │                                                  │
│         ▼                                                  │
│  Next.js (App Router)                                      │
│    ├── /marcacion   (kiosko: cámara + matching facial)     │
│    ├── /admin       (CRUD usuarios, importar Excel)        │
│    ├── /admin/reportes (asistencia, cumplimiento,          │
│    │                    consolidado, constancias)          │
│    └── /api/*       (route handlers)                        │
│         │                                                  │
│         ▼                                                  │
│  SQL Server (servidores de la fundación)                   │
└─────────────────────────────────────────────────────────┘
         ▲                    ▲                    ▲
         │ HTTPS              │ HTTPS              │ HTTPS
   ┌─────────┐          ┌─────────┐          ┌─────────┐
   │  PC #2  │          │  PC #3  │          │  PC #N  │
   │ + webcam│          │ + webcam│          │ + webcam│
   │ kiosko  │          │ kiosko  │          │ kiosko  │
   └─────────┘          └─────────┘          └─────────┘
```

### Por qué HTTPS interno es un requisito crítico (no un detalle opcional)

El acceso a cámara (`getUserMedia`) en el navegador solo funciona en contexto seguro (HTTPS o
`localhost`). Sin HTTPS interno, la cámara solo funcionaría en el PC que aloja la app, rompiendo
el modelo de varios kioskos consumiendo un servidor central. Está pendiente de validar factibilidad
con el equipo de IT de la fundación (permisos de administrador en PCs cliente, DNS/hosts interno,
IP fija del servidor).

## Estructura de carpetas sugerida

```
src/
├── app/
│   ├── marcacion/
│   │   └── page.tsx                    # kiosko: captura + matching + feedback
│   ├── admin/
│   │   ├── usuarios/
│   │   │   ├── page.tsx                # listado + CRUD
│   │   │   └── importar/page.tsx       # importar Excel
│   │   └── enrolar/[userId]/page.tsx   # captura de rostro (3-5 fotos)
│   ├── reportes/
│   │   └── page.tsx                    # tabla con filtros + export
│   └── api/
│       ├── marcacion/route.ts
│       ├── usuarios/route.ts
│       ├── usuarios/importar/route.ts
│       └── reportes/export/route.ts
├── lib/
│   ├── faceMatcher.ts
│   ├── db.ts                           # cliente SQL Server
│   └── excel.ts                        # parseo/export con SheetJS
└── store/
    └── kioskoStore.ts                  # Zustand: estado de captura/feedback
```

## Módulos funcionales

1. **Marcación (kiosko):** vista fullscreen con cámara activa, detección y matching facial
   automático contra los usuarios enrolados, feedback inmediato de éxito/fallo, fallback a QR
   del carnet si el reconocimiento falla repetidamente.
2. **Administración:** CRUD de practicantes (crear, listar, editar, inactivar), importación
   masiva desde Excel con reporte de insertados/duplicados/errores (columna opcional **Tipo**:
   Universidad / Colegio / Natural; sin ella se asume universidad), pantalla de enrolamiento
   facial (captura de 3-5 fotos por usuario para mejorar precisión del matching).
3. **Reportes:** tabla filtrable por universidad/entidad/estado con horas cumplidas, horas
   restantes y última marcación por practicante; identificación de próximos a finalizar;
   exportación a Excel.

## Modelo de datos (borrador, SQL Server)

- `users`: id, cedula, nombre, email (opcional), tipo (`practicante` | `natural`, ver
  `src/lib/usuarios/tipoUsuario.ts`), institucion_id y sede_id (FK; NULL en naturales),
  horas_requeridas (0 en naturales), fecha_inicio (DATE), hora_inicio / hora_fin ("HH:mm",
  horario asignado; obligatorio en naturales), activo, fecha_registro, minutos_previos (horas que
  traía de antes de la app, en minutos; 0 si no tenía) y minutos_previos_editado_en /
  minutos_previos_editado_por_id (quién y cuándo las cambió por última vez)
- `institucion`: id, nombre (único), tipo (`universidad` | `tecnica` | `colegio`),
  horas_exigidas (valor por defecto de las horas requeridas al asignarla), activa. No se borra:
  se inactiva.
- `sede`: id, nombre (único), direccion, hora_apertura / hora_cierre ("HH:mm", horario por
  defecto de sus practicantes), activa. No se borra: se inactiva.
- `face_embeddings`: id, user_id (FK), embedding (VARBINARY), modelo, fecha_captura
- `kiosko`: id, ip (única), numero (opcional; único entre kioskos activos, lo valida `kioskoService`
  porque en SQL Server un `UNIQUE` sobre columna opcional solo admite un `NULL`), sede_id (FK opcional),
  detectado_en, ultima_actividad, dado_de_baja_en (opcional). El servidor identifica el kiosko por la IP (`clientIp`: última
  entrada de `x-forwarded-for`, la que agrega el proxy); una IP nueva crea un kiosko «sin registrar»
  y coordinación le asigna número y sede en Configuración › Kioskos. Un kiosko sin registrar **marca
  igual** y Configuración avisa (decisión de la cliente: «permitir y avisar»). El kiosko avisa cada
  minuto (`POST /api/marcacion/kiosko`); «en línea» = actividad en los últimos 3 min.
  Requiere IP fija o reservada por kiosko. No se borran: «Dar de baja» llena `dado_de_baja_en`, el
  kiosko sale de la tabla, del conteo, del aviso y de las tarjetas de sede, y su número queda libre.
  Si esa IP vuelve a pedir algo (aviso o marcación), reaparece como kiosko nuevo sin registrar: se
  limpian `dado_de_baja_en`, número y sede, y `detectado_en` pasa a ese momento. Nunca bloquea marcar.
- `attendance_logs`: id, user_id (FK), tipo (IN/OUT), metodo (face/qr/manual), confianza, device_id
  (IP del kiosko en rostro/QR, `"coordinacion"` en manuales, `"sin-ip"` si la petición no trajo IP;
  las filas anteriores dicen `"kiosko-1"`), kiosko_id (FK opcional; NULL en manuales, en filas
  anteriores y si la identificación falló: nunca impide marcar), marcado_en, más los campos de corrección: registrado_por_id (admin que la creó a mano), motivo
  (obligatorio en manuales, 3–300 caracteres), anulada_en, anulada_por_id, motivo_anulacion y
  reemplaza_a_id (la marcación que esta copia sustituye), accion (`registrar-entrada` |
  `registrar-salida` | `corregir` | `restaurar` | `reasignar`, solo en filas de coordinación) y
  registradaEn (cuándo se escribió la fila; NULL en filas anteriores a la columna). **Nada se borra**: anular marca la fila y
  corregir / restaurar / reasignar anulan la original y crean una copia con `reemplaza_a_id`.
  Las manuales llevan `metodo = "manual"` y `device_id = "coordinacion"`, y no pasan por el
  «tiempo mínimo antes de la salida». Toda lectura que alimente horas, tipo de la siguiente
  marcación, reportes, exportaciones o Marcaciones de hoy filtra con `MARCACION_VALIDA`
  (`src/lib/server/marcacionValida.ts`).
- `carnet_virtual`: user_id (PK/FK), token (único), creado_en, enviado_en, enviado_a. El QR
  codifica `CARNET:<token>` (`src/lib/carnetQr.ts`), nunca la cédula; "enviar uno nuevo" cambia
  el token y el QR anterior deja de servir. Es tabla aparte porque en SQL Server un `UNIQUE`
  sobre una columna opcional solo admite un `NULL`.
- `configuracion_smtp`: una sola fila (id = 1) con servidor, puerto, seguridad
  (`starttls` | `tls` | `ninguna`), usuario, contraseña cifrada y remitente.
- `configuracion`: una sola fila (id = 1) con las reglas de la maqueta 4g — tolerancia de llegada,
  tiempo mínimo antes de la salida, exigencia del reconocimiento, intentos antes del respaldo y
  jornada máxima por día. Sin fila se usan los valores por defecto de `src/lib/configRules.ts`.
  Tolerancia de llegada y tiempo mínimo antes de la salida tienen además una versión para
  voluntarios naturales (`reglasPara` en `src/lib/configRules.ts`). Incluye también
  `carnets_por_hora` (por defecto 100, entre 1 y 10.000): ritmo y tope del envío masivo de carnets.
- `envio_carnets`: id, iniciado_por_id (FK admin), estado (`en-curso` | `pausado` | `terminado`),
  motivo_pausa, total, creado_en, terminado_en. Solo uno `en-curso` o `pausado` a la vez.
- `envio_carnet_item`: id, envio_id (FK), user_id (FK), estado (`pendiente` | `enviando` |
  `enviado` | `omitido` | `error`), motivo_error, intentado_en. Es la instantánea de los pendientes
  al iniciar (activos, con correo y sin carnet enviado). Un error global de correo (servidor,
  credenciales, red) pausa el envío entero; un error del destinatario solo marca ese item. Un item
  `enviando` por más de 10 min al arrancar pasa a `error` («No sabemos si el correo llegó»).

Universidad / técnica / colegio no es un tipo de usuario: lo dice la institución (maqueta 4f,
`src/lib/catalogo/`). La interfaz dice siempre **Institución** y **Sede**; «Entidad» solo sobrevive
como alias de columna al importar. La importación nunca crea instituciones ni sedes: rechaza la
fila con el nombre que no encontró.

Las horas cumplidas se calculan a partir de `attendance_logs` (pares IN/OUT), no se guardan como
campo persistente, para evitar inconsistencias. Lo mismo la llegada tarde: se deriva del horario
asignado y la tolerancia, nunca se guarda. La única excepción son las **horas previas a la app**
(`minutos_previos`, las que la fundación llevaba en papel): las escribe coordinación en el formulario
del usuario (interruptor «Tiene horas registradas antes de la app»; apagado guarda 0) y se suman con
`accumulatedMs` (`src/lib/server/workedTime.ts`) a toda cifra de horas acumuladas (Cumplimiento,
Consolidado, Asistencia, perfil, kiosko, constancias). No tienen fecha: nunca cuentan en la jornada
del día ni en el período de una constancia, que la muestra aparte. La importación no las trae.

`fecha_inicio` es una columna DATE: Prisma la maneja como medianoche UTC. Guardar con
`Date.UTC(...)` y mostrar con getters UTC (`dbDateToIso`) para que no se corra un día.

### Reglas de marcación (configurables en 4g)

- **Exigencia del reconocimiento** → umbral de distancia facial: flexible 0.55 · equilibrado 0.5 ·
  estricto 0.45. Reemplaza a la antigua variable `FACE_MATCH_THRESHOLD`.
- **Tiempo mínimo antes de la salida:** si alguien intenta marcar salida antes de ese tiempo desde
  su entrada del día, **no se registra nada** y el kiosko le pide hablar con coordinación para que
  registre la salida manualmente. Evita pares entrada/salida instantáneos.
- **Tolerancia de llegada:** minutos tras `hora_inicio` antes de contar como llegada tarde. La
  entrada sí se registra; el kiosko muestra una píldora ámbar.
- **Intentos antes del respaldo:** fallos seguidos en un kiosko (se reinicia tras 2 min o con un
  reconocimiento) antes de remitir a coordinación / QR.
- **Jornada máxima por día:** tope de lo que suma cada día en `sumWorkedMs`.
- **Concurrencia:** leer la última marcación del día y escribir la siguiente va en una sola
  transacción `Serializable` que primero bloquea la fila del usuario (`UPDLOCK`), con reintento
  ante `P2034` (`decidirYRegistrar` en `marcacionService.ts`). Así dos kioskos, o rostro + QR, que
  reconocen a la misma persona a la vez no registran dos ENTRADAS seguidas.
- **Voluntarios naturales:** acumulan horas igual que los practicantes, pero sin meta (sin
  horas requeridas, progreso ni fecha estimada de fin). Usan su propia tolerancia de llegada
  y su propio tiempo mínimo antes de la salida; el resto de reglas es común.

## Imagen de marca y sistema de diseño

Las maquetas aprobadas son la fuente de verdad visual. Mantener estos valores al construir la UI
real; si algo no está definido aquí, derivarlo de estos tokens antes de inventar valores nuevos.

**Referencia:** `Control de Tiempos.dc.html` (maquetas) y `Control de Tiempos Deck.dc.html`
(presentación) en este proyecto.

### Principio

Institucional, confiable y cálido — es una ONG, no una corporación. Funcional y limpio:
**la legibilidad manda sobre la decoración**. Sin gradientes decorativos, sin emoji, sin sombras
llamativas, sin iconografía inventada. Dos superficies de fondo como máximo por pantalla.

### Paleta

| Token | Hex | Uso |
|---|---|---|
| `navy` | `#131e3d` | Color base de marca: barra lateral, encabezados, fondo del kiosko, texto principal |
| `navy-2` | `#1b2a52` / `#0f1831` | Variantes de superficie sobre navy (paneles, pies de tarjeta) |
| `red` | `#cf1f2e` | Acento de marca: acción primaria, enlaces, estado *no reconocido* |
| `red-ink` | `#a5141f` | Texto rojo sobre fondo claro (contraste AA) y hover de enlaces |
| `green` | `#1f7a4d` | **Solo éxito**: marcación registrada, exportar a Excel, progreso saludable |
| `green-ink` | `#14603a` | Texto verde sobre fondo claro |
| `amber` | `#d98c1f` | **Solo proceso en curso / advertencia**: detectando, llegada tarde, progreso bajo |
| `amber-ink` | `#8a5510` | Texto ámbar sobre fondo claro |
| `bone` | `#f6f4ef` | Fondo de aplicación (módulos de admin y reportes) |
| `bone-2` | `#f1eee8` | Encabezados de tabla, fondo de sección |
| `row-alt` | `#fbfaf7` | Filas alternas de tabla |
| `white` | `#ffffff` | Tarjetas, superficie de tabla |
| `border` | `rgba(19,30,61,.12)` | Bordes de tarjetas y tablas |

Jerarquía de texto sobre fondo claro: `#131e3d` → `rgba(19,30,61,.7)` → `rgba(19,30,61,.55)`.
Sobre navy: `#fff` → `rgba(255,255,255,.72)` → `rgba(255,255,255,.5)`.

**Regla de semántica de color:** verde nunca decora, solo confirma. Ámbar nunca es error, solo
proceso o advertencia. Rojo es a la vez acento de marca y error — en contexto de error va siempre
acompañado de texto explícito, nunca solo color.

### Tipografía

- **Familia única:** `Archivo` (Google Fonts), pesos 400/500/600/700/800.
- **Cifras:** `font-variant-numeric: tabular-nums` obligatorio en horas, cédulas, contadores y
  cualquier columna numérica — evita que los números "salten" al actualizarse.
- **Monoespaciada:** `IBM Plex Mono` solo para etiquetas técnicas menores (encabezados de sección
  en la barra lateral, marcas de placeholder). Nunca para contenido.
- Títulos con `letter-spacing: -.02em` a `-.035em`; etiquetas en versalitas con `letter-spacing`
  positivo (`.08em`–`.26em`).

Escala por contexto:

| Contexto | Tamaños |
|---|---|
| Kiosko — mensaje principal | 46–76 px, peso 700/800 |
| Kiosko — hora / dato clave | 54–92 px, peso 800, tabular |
| Kiosko — texto de apoyo | 20–26 px, **nunca menos de 20 px** |
| Admin — título de página | 27 px / 700 |
| Admin — texto de tabla | 14–14,5 px |
| Admin — encabezado de tabla | 11,5 px / 600 / versalitas |
| Admin — cifras de resumen | 38–40 px / 800 tabular |

### Formas y espaciado

- Radios: `6 px` controles e inputs · `8–12 px` tarjetas y modales · `999px` chips y píldoras de estado.
- Bordes de `1px` (`1.5px` en botones secundarios e inputs) antes que sombras. Sombra solo para
  elevación real (modales, tarjeta flotante sobre la cámara).
- Sin sombras de color ni glow.
- Barra lateral de admin: `236 px` fija, fondo navy, sección activa en rojo.
- Densidad de tabla **cómoda**: `15–17 px` de padding vertical por fila, filas alternas en `row-alt`.
- Layouts con flex/grid y `gap`; nunca márgenes sueltos entre hermanos.

### Patrones de UI establecidos

- **Avisos (`notificar`, `src/lib/client/avisos.ts`):** toda acción de administración que guarda o
  cambia algo avisa con un toast abajo a la derecha. Éxito verde, 4 s; error rojo con texto, 8 s y
  botón de cerrar. Si el error es de campos: «Revisa los campos marcados» y el detalle queda en cada
  campo. Sin mensaje: «No pudimos completar la acción. Inténtalo de nuevo.». No se usan en el
  kiosko ni en el login (ahí el feedback es la pantalla) ni para datos que ya se ven en pantalla.
- **Botones:** primario = fondo `red`, texto blanco · exportar = fondo `green` · secundario =
  borde `1.5px rgba(19,30,61,.25)`, texto navy, fondo blanco · deshabilitado = fondo
  `rgba(19,30,61,.15)`, texto `rgba(19,30,61,.45)`.
- **Píldoras de estado:** Activo = `#e3f1e9` / `#14603a` · Inactivo = `#f0ece5` /
  `rgba(19,30,61,.6)` · Sin rostro = `#fbeedd` / `#8a5510`.
- **Filtros (`FilterBar`, `src/components/admin/filter-bar.tsx`):** siempre visibles bajo el
  título, nunca detrás de un menú. Los desplegables no se mueven (el aplicado lleva un contador)
  y lo aplicado baja a la fila «Filtrando por», un chip con `✕` por filtro y «Quitar todos». Un
  filtro en su valor por defecto sin forma de apagarse (`offValue`) no sale como chip.
- **Desplegables (`Select`, `src/components/ui/select.tsx`):** nunca `<select>` nativo en admin;
  la lista nativa del sistema rompe la marca. Listas largas con búsqueda: `Combobox` de base-ui
  (ver `InstitucionCombobox`). En e2e se eligen con `elegir()` de `e2e/helpers/controles.ts`.
- **Fechas y horas (`DatePicker`, `DateRangePicker`, `TimePicker` en `src/components/ui/`):**
  nunca `type="date"` / `type="time"`. Se escriben (5/10/2026, 8:07, 1730, 8 pm) o se eligen;
  envían el mismo formato que antes (`YYYY-MM-DD`, `HH:mm` 24 h) en un campo oculto con `name`.
  El calendario es `react-day-picker` sin su hoja de estilos (`src/components/ui/calendar.tsx`).
  Ojo: los eventos de sus cajas internas suben hasta el `onChange` del `<form>`; un formulario
  que los use controlados no debe releer esos valores del DOM en su `onChange`.
- **Progreso de horas:** barra de `8 px` (`radius 4px`, pista `#eceae4`) dentro de tablas; anillo
  con `conic-gradient` para tarjetas destacadas. Color por tramo: `green` ≥50 %, `amber` 25–49 %,
  `red` <25 %. Siempre acompañado del número (`126 / 240`), nunca solo la barra.
- **Acciones de tabla:** acciones textuales en rojo, alineadas a la derecha. En Usuarios, `Editar`
  va siempre (última, en la misma columna) y quien no tiene rostro suma `Enrolar` antes: el
  enrolamiento facial es opcional, hay quien marca solo con el QR del carnet.
- **Errores de importación:** resumen en tres cifras (insertados / duplicados / con error) y luego
  tabla de detalle con **fila, dato y motivo en español llano** ("La cédula tiene letras"), más
  descarga de las filas fallidas. Nunca códigos de error ni mensajes de excepción crudos.

### Reglas específicas del kiosko

- Pantalla completa sobre navy, **sin ningún control de administración visible**.
- Guía de rostro: óvalo `border-radius: 50%/46%`, ~`340×440 px`. Punteado blanco pulsando en
  espera; sólido ámbar con halo al detectar.
- El feedback ocupa la pantalla y **el color comunica antes que el texto**: verde = registrado,
  rojo = no reconocido. Se debe entender en 1–2 segundos a distancia.
- Éxito muestra siempre: nombre, hora y tipo (ENTRADA/SALIDA) explícito. La salida añade jornada
  del día y horas acumuladas.
- El tipo de marcación se deduce de la última marcación del día; el practicante nunca lo elige.
- El fallo ofrece el QR del carnet **en la misma pantalla**, con reintento automático y cuenta
  regresiva visible. Solo tras agotar "Intentos antes del respaldo": entonces la pantalla roja
  muestra una vista en vivo de la cámara y el kiosko busca el QR del carnet virtual
  (`useQrScanner`) durante 15 s (la maqueta decía 8 s; se amplió para alcanzar a sacar el
  celular). La marcación por QR va a `POST /api/marcacion/qr` y queda con `metodo = "qr"`. Nadie queda atrapado ni debe pedir ayuda para volver al estado inicial.
- Vuelve solo al estado de espera (~3 s). Cero interacción táctil o de teclado requerida.
- **Unidades (implementación):** las maquetas del kiosko usan un lienzo de 1280×720. Dentro de
  `.kiosko-canvas`, `--u` es un píxel de ese lienzo escalado a la pantalla y `--spacing` vale
  `--u`, así que `p-36`, `gap-52` o `w-340` son medidas de maqueta; `ktext-46` hace lo mismo con
  la letra. No usar `px` fijos dentro del kiosko.
- El estado del kiosko vive en `src/app/marcacion/kiosko.tsx` con estado local de React; no se
  necesitó Zustand (un solo componente dueño del flujo).

### Accesibilidad y resoluciones

- Contraste mínimo 4.5:1 en texto (3:1 solo a escala de titular). Usar las variantes `*-ink` para
  texto de color sobre fondo claro; nunca texto con opacidad reducida sobre acento o foto.
- Objetivos táctiles/clicables del kiosko ≥ 44 px.
- Verificar en **1366×768 y 1920×1080**. Responsive móvil no es prioridad, pero la app no debe
  romperse ni recortar contenido entre esas resoluciones: usar `max-width` y tracks de grid
  flexibles (`minmax(0,1fr)`), evitar alturas fijas en contenedores con texto.
- Toda la interfaz y todos los mensajes van **en español**, sin jerga técnica: la coordinadora no
  tiene perfil técnico.

## Decisiones pendientes / por confirmar

- [ ] Factibilidad de IT sobre HTTPS interno (certificado CA, permisos admin en PCs cliente, DNS/hosts)
      — la lista de lo que hay que pedirle a IT está en `docs/despliegue/README.md`
- [ ] Sistema del servidor: Windows Server + IIS o Linux + nginx (hay guía para ambos); validar ahí
      que `@tensorflow/tfjs-node` y `canvas` cargan con Node 22 LTS antes del piloto
- [ ] `face-api.js` (MVP simple) vs. InsightFace/ArcFace vía FastAPI (mayor precisión) para el
      reconocimiento facial
- [ ] Qué datos existen en el CRM mencionado por la fundación y si vale la pena integrarlo en vez
      de duplicar información
- [ ] Política de eliminación vs. inactivación de usuarios en el módulo de administración
- [ ] Duración/fecha límite formal de la práctica, para el objetivo SMART del proyecto
- [ ] Logo oficial en vectorial (SVG) — las maquetas usan una marca de posición
- [x] Corrección manual de marcaciones (maqueta 4e): registrar salida / entrada, corregir hora,
      anular, restaurar y reasignar, con motivo obligatorio; salidas olvidadas y salidas tempranas
      se corrigen desde el perfil o desde «Salidas sin marcar» en Marcaciones de hoy
- [x] Formulario de crear/editar usuario (4c), listado (2a), importación (2b) y enrolamiento (2c)
- [x] Vista de detalle del practicante con historial (maqueta 4d): `/admin/usuarios/[userId]`
- [ ] Fin estimado en el perfil (4d): definir con la cliente a qué ritmo proyectar las horas restantes
- [ ] Roles de administradores (coordinación / apoyo / consulta, maqueta 4g) — confirmar con la
      cliente; hoy todo administrador puede todo
- [x] Catálogo de Instituciones y sedes (4f): desplegables en formulario y filtros; la
      importación valida contra el catálogo
- [x] Estado de los kioskos en las tarjetas de sede (4f): cuántos tiene y cuántos están en línea
- [x] Dar de baja kioskos que ya no existen: Configuración › Kioskos › «Dar de baja» libera el número;
      los dados de baja se listan aparte y reaparecen sin registrar si su IP vuelve
- [ ] Fusionar instituciones o sedes duplicadas (reasignar sus usuarios) cuando haya datos reales
- [ ] Días de atención de la sede (la maqueta muestra L–V / L–S)
- [x] Reportes por institución y sede (módulo 3): `/admin/reportes/consolidado`, con las horas
      calculadas igual que Cumplimiento (`getConsolidado` reutiliza `load` de `reporteService`)
- [x] Constancia de horas por persona (`/admin/reportes/constancias`): página imprimible
      («Guardar como PDF» del navegador, sin librería de PDF) + Excel del detalle diario
- [x] Constancias en lote (`/admin/reportes/constancias/lote`): exige institución o sede, tope de
      300 por lote, una hoja por persona; usa la misma `armarConstancia` que la constancia individual
- [x] Auditoría de correcciones (`/admin/reportes/auditoria`): usa `accion` y `registradaEn`;
      las correcciones anteriores a esas columnas salen con la acción deducida y sin fecha
- [ ] "Cierre automático sin salida" (4g): hoy una entrada sin salida queda pendiente y no suma
- [x] Brandear la app con el tema de shadcn/ui (tokens cableados en `globals.css`)
- [x] QR del carnet como respaldo en el kiosko (maqueta 1e): carnet virtual por correo, leído
      con la webcam del kiosko
- [x] Envío masivo de carnets virtuales (Usuarios › Enviar carnets pendientes), con ritmo
      configurable (`carnets_por_hora`), pausa y reanudación
- [ ] Confirmar con IT el límite de envíos por hora del proveedor SMTP y ajustar `carnets_por_hora`
      (con ~2.700 practicantes, 100 por hora son unas 27 horas)
- [ ] La app debe correr como un único proceso `next start`: el trabajador del envío de carnets vive
      dentro y dos procesos competirían por el mismo lote (las guías de `docs/despliegue/` lo
      cumplen con NSSM o systemd; nunca iisnode ni PM2 en modo cluster)
- [ ] Confirmar con IT qué servidor SMTP usar y que la red interna permite la salida a él
      (puertos 587/465) — sin eso no salen los carnets
- [x] Identificador por kiosko: por IP en el servidor, número y sede en Configuración › Kioskos
- [ ] Pedir a IT una IP fija o reservada (DHCP) para cada PC kiosko
- [x] Licencia: Apache 2.0 (`LICENSE`). La autoría (Daniel Castaño y David Delgado) y la
      atribución al Banco de Alimentos de Bogotá van en `NOTICE`, que toda redistribución debe
      conservar. Una dependencia nueva debe tener licencia compatible y sumarse a `NOTICE`
- [ ] Carta firmada por el representante legal del Banco (razón social: Banco de Alimentos de
      Bogotá, NIT 830.086.601-7): reconoce la autoría y que usa el sistema bajo Apache 2.0
- [ ] Registrar el software en la Dirección Nacional de Derecho de Autor (DNDA)

## Preferencias de desarrollo

- Código en TypeScript, ejemplos completos y funcionales
- Priorizar buenas prácticas modernas de React/Next.js, manejo de estado y performance
- Evitar soluciones obsoletas o poco mantenibles; si hay algo mejor que lo planteado, sugerirlo
- Incluir estructura de archivos/arquitectura cuando aplique
- Para debugging: pasos claros de reproducción y solución
- Respetar la sección **Imagen de marca y sistema de diseño**: no introducir colores, fuentes ni
  radios fuera de los tokens definidos sin acordarlo primero
- **Revisión final con React Doctor:** antes de cerrar una feature, después de tests, `tsc`,
  build y e2e, correr `pnpx react-doctor@latest --verbose --scope changed` (o `pnpm doctor`) y
  revisar cada hallazgo: arreglar los que sean defectos reales y anotar por qué se descartan los
  demás. No aplicar sus «fixes» a ciegas: ya propuso usar el texto como `key` en una lista con
  textos repetidos, que reintroducía un bug. Falsos positivos conocidos, que no se tocan:
  `async-await-in-loop` en `envioCarnetsService` (es secuencial a propósito, por
  `carnets_por_hora`), `only-export-components` en `button`/`badge` de shadcn, `no-fetch-in-effect`
  en el bucle del kiosko, `js-set-map-lookups` sobre `String.includes` en `auditoria.ts` y
  `no-fetch-response-used-without-status-check` cuando `response.ok` se revisa antes de leer el cuerpo.
- **Mensajes de commit en español con formato [Conventional Commits](https://www.conventionalcommits.org/es/v1.0.0/)**:
  `tipo(ámbito opcional): descripción` en imperativo y minúscula, sin punto final. Tipos:
  `feat`, `fix`, `refactor`, `style`, `docs`, `test`, `chore`, `build`, `perf`. Cuerpo opcional
  explicando el *porqué*; `BREAKING CHANGE:` en el pie si aplica.
  Ej.: `feat(kiosko): agrega pantallas de éxito y fallo de marcación`
