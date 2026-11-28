#!/bin/bash
# Pralinowy Labirynt – start w trybie kiosku (macOS)
DIR="$(cd "$(dirname "$0")" && pwd)"
URL="file://$DIR/index.html"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
"$CHROME" --kiosk --app="$URL" --user-data-dir="$HOME/.wedel-kiosk" \
  --autoplay-policy=no-user-gesture-required --disable-pinch --overscroll-history-navigation=0 \
  --no-first-run --disable-translate --noerrdialogs --disable-session-crashed-bubble &
