# Copia de seguridad diaria de la base de Medicion de tiempos (docs/despliegue/windows.md).
# Programarla con el Programador de tareas. Requiere sqlcmd.
# Ojo: la ruta del .bak es una ruta del equipo donde corre SQL Server, no de este servidor.
param(
  [string]$Servidor = "localhost",
  [string]$BaseDeDatos = "medicion_tiempos",
  [string]$Carpeta = "D:\Backups\medicion-tiempos",
  [int]$DiasRetencion = 30
)

$ErrorActionPreference = "Stop"

New-Item -ItemType Directory -Force -Path $Carpeta | Out-Null
$archivo = Join-Path $Carpeta ("{0}_{1}.bak" -f $BaseDeDatos, (Get-Date -Format "yyyyMMdd_HHmm"))

# -E: autenticacion de Windows (la cuenta de la tarea debe poder respaldar la base).
# -b: sqlcmd sale con error si el BACKUP falla.
sqlcmd -S $Servidor -E -b -Q "BACKUP DATABASE [$BaseDeDatos] TO DISK = N'$archivo' WITH INIT, CHECKSUM"
if ($LASTEXITCODE -ne 0) {
  throw "La copia de seguridad fallo (sqlcmd termino con codigo $LASTEXITCODE)."
}

Get-ChildItem -Path $Carpeta -Filter "$($BaseDeDatos)_*.bak" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$DiasRetencion) } |
  Remove-Item
