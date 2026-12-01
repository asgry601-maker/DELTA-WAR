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
        echo Starting local server with Python...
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

echo ERROR: Python 3 was not found.
echo Install Python 3, then run START.bat again.
echo The game needs a local web server; opening index.html directly will not work.
pause
exit /b 1

:open_game
echo Waiting for the local server...
timeout /t 3 /nobreak >nul
start "" "http://127.0.0.1:8000/"
echo.
echo DELTA WAR should now open in your default browser.
echo Keep the server window open while playing.
echo Close the DELTA WAR - Local Server window to stop the server.
endlocal
