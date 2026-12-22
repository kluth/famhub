#!/usr/bin/env sh
# Lädt das Sprecher-Modell für die Anmeldung per Stimme (WeSpeaker ResNet34, ca. 26 MB).
# Läuft im Docker-Build und lokal.
#
#   sh scripts/fetch-speaker-model.sh [Zielordner]     (Standard: models/speaker)
set -eu

URL="https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-recongition-models/wespeaker_en_voxceleb_resnet34.onnx"
SHA256="6928c40c3b5c695352998c261cb6f2250c4e52a991e324c0f63c2e10fe7c31f8"
DEST="${1:-models/speaker}"
FILE="$DEST/wespeaker-resnet34.onnx"

if [ -f "$FILE" ]; then
	echo "Sprecher-Modell schon vorhanden: $FILE"
	exit 0
fi

mkdir -p "$DEST"
echo "Lade $URL …"
if command -v curl >/dev/null 2>&1; then
	curl -fsSL "$URL" -o "$FILE.part"
else
	wget -qO "$FILE.part" "$URL"
fi
echo "$SHA256  $FILE.part" | sha256sum -c - >/dev/null
mv "$FILE.part" "$FILE"
echo "Sprecher-Modell gespeichert: $FILE"
