@echo off
REM Arranca Medicion de tiempos. Lo ejecuta el servicio de NSSM (docs/despliegue/windows.md).
REM Un solo proceso: el envio masivo de carnets corre dentro de este mismo proceso.
REM Escucha solo en 127.0.0.1: desde la red se entra por IIS (HTTPS).

REM La carpeta del proyecto es dos niveles arriba de este archivo (deploy\windows\).
REM Los modelos faciales se buscan en public\models a partir de esta carpeta.
cd /d "%~dp0..\.."

"C:\Program Files\nodejs\node.exe" node_modules\next\dist\bin\next start -p 3000 -H 127.0.0.1
