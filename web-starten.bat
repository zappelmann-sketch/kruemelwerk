@echo off
chcp 65001 >nul
rem Startet den kleinen Webserver und oeffnet die App im Standardbrowser.
rem Das Fenster offen lassen, solange die App benutzt wird. Beenden mit Strg+C oder Fenster schliessen.
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js wurde nicht gefunden. Bitte von https://nodejs.org installieren und noch einmal starten.
  pause
  exit /b 1
)
node tools\server.mjs --open
pause
