@echo off
setlocal
cd /d "%~dp0"

echo ========================================
echo              DELTA WAR
echo ========================================
echo.

where py >nul 2>nul
if not errorlevel 1 (
    py -3 --version >nul 2>nul
    if not errorlevel 1 (
        echo Starting local-only server with Python (no internet required)...
        start "DELTA WAR - Local Server" cmd /k "cd /d ""%~dp0"" && py -3 -m http.server 8000 --bind 127.0.0.1"
        goto :open_game
    )
)

where python >nul 2>nul
if not errorlevel 1 (
    python --version >nul 2>nul
    if not errorlevel 1 (
        echo Starting local server with Python...
        start "DELTA WAR - Local Server" cmd /k "cd /d ""%~dp0"" && python -m http.server 8000 --bind 127.0.0.1"
        goto :open_game
    )
)

echo Python 3 was not found. Opening the bundled local game files directly...
start "" "%~dp0index.html"
exit /b 0

:open_game
echo Waiting for the local server...
timeout /t 3 /nobreak >nul
start "" "http://127.0.0.1:8000/"
echo.
echo DELTA WAR should now open in your default browser.
echo All game data is loaded from this folder; internet access is not required.
echo Keep the server window open while playing.
echo Close the DELTA WAR - Local Server window to stop the server.
endlocal
