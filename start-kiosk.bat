@echo off
REM Pralinowy Labirynt - start w trybie kiosku (Windows)
set DIR=%~dp0
set URL=file:///%DIR:\=/%index.html
set CHROME="C:\Program Files\Google\Chrome\Application\chrome.exe"
if not exist %CHROME% set CHROME="C:\Program Files (x86)\Google\Chrome\Application\chrome.exe"
start "" %CHROME% --kiosk --app="%URL%" --user-data-dir="%LOCALAPPDATA%\wedel-kiosk" --autoplay-policy=no-user-gesture-required --disable-pinch --overscroll-history-navigation=0 --no-first-run --disable-translate --noerrdialogs --disable-session-crashed-bubble
