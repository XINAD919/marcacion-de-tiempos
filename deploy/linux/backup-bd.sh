#!/usr/bin/env bash
# Copia de seguridad diaria de la base de Medición de tiempos (docs/despliegue/linux.md).
# Programarla con cron. Requiere sqlcmd.
# Ojo: CARPETA es una ruta del equipo donde corre SQL Server, no necesariamente de este servidor.
#
# Variables (con valores por defecto):
#   SERVIDOR=localhost  BASE=medicion_tiempos  USUARIO=medicion_backup
#   CARPETA=/var/opt/mssql/backups/medicion-tiempos  DIAS=30
#   SQLCMDPASSWORD  contraseña de USUARIO (obligatoria; sqlcmd la lee del entorno)
set -euo pipefail

SERVIDOR="${SERVIDOR:-localhost}"
BASE="${BASE:-medicion_tiempos}"
USUARIO="${USUARIO:-medicion_backup}"
CARPETA="${CARPETA:-/var/opt/mssql/backups/medicion-tiempos}"
DIAS="${DIAS:-30}"
: "${SQLCMDPASSWORD:?Falta SQLCMDPASSWORD con la contraseña de $USUARIO}"

archivo="$CARPETA/${BASE}_$(date +%Y%m%d_%H%M).bak"

# -C: confía en el certificado del SQL Server interno. -b: sale con error si el BACKUP falla.
sqlcmd -S "$SERVIDOR" -U "$USUARIO" -C -b \
  -Q "BACKUP DATABASE [$BASE] TO DISK = N'$archivo' WITH INIT, CHECKSUM"

# La limpieza solo funciona si SQL Server corre en este mismo equipo.
if [ -d "$CARPETA" ]; then
  find "$CARPETA" -name "${BASE}_*.bak" -mtime +"$DIAS" -delete
fi
