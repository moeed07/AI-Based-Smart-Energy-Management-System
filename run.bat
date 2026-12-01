@echo off
REM One-click start for EnergyMind: builds the C++ bridge if needed, then starts the web server.
REM Usage: run.bat            (serves on port 8080)
REM        run.bat 9000       (serves on another port)
setlocal
cd /d "%~dp0"
set "PORT=%~1"
if "%PORT%"=="" set "PORT=8080"
if not exist "bridge\build\EnergyBridge.exe" (
  echo [EnergyMind] Building the C++ engine bridge...
  call "bridge\build.bat" || (echo Build failed. & pause & exit /b 1)
)
python -c "import flask" 2>nul || (
  echo [EnergyMind] Installing Flask...
  python -m pip install flask || (echo Could not install Flask. & pause & exit /b 1)
)
start "" http://127.0.0.1:%PORT%/
python server\app.py
