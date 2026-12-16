@echo off
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\pack-portable.ps1" -Interactive
exit /b %ERRORLEVEL%
