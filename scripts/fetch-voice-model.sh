#!/usr/bin/env sh
# Lädt das Offline-Sprachmodell für das Aktivierungswort (Vosk, Deutsch, ca. 45 MB)
# und legt es so ab, wie vosk-browser es erwartet (tar.gz). Läuft im Docker-Build und lokal.
#
#   sh scripts/fetch-voice-model.sh [Zielordner]     (Standard: static/voice)
set -eu

NAME="vosk-model-small-de-0.15"
URL="https://alphacephei.com/vosk/models/$NAME.zip"
SHA256="b7e53c90b1f0a38456f4cd62b366ecd58803cd97cd42b06438e2c131713d5e43"
DEST="${1:-static/voice}"

if [ -f "$DEST/$NAME.tar.gz" ]; then
	echo "Sprachmodell schon vorhanden: $DEST/$NAME.tar.gz"
	exit 0
fi

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
echo "Lade $URL …"
if command -v curl >/dev/null 2>&1; then
	curl -fsSL "$URL" -o "$work/model.zip"
else
	wget -qO "$work/model.zip" "$URL"
fi
echo "$SHA256  $work/model.zip" | sha256sum -c - >/dev/null
(cd "$work" && unzip -q model.zip)
mkdir -p "$DEST"
tar -C "$work" -czf "$DEST/$NAME.tar.gz.part" "$NAME"
mv "$DEST/$NAME.tar.gz.part" "$DEST/$NAME.tar.gz"
echo "Sprachmodell gespeichert: $DEST/$NAME.tar.gz"
