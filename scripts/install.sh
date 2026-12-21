#!/usr/bin/env bash
# Deutsche Anführungszeichen „…“ in Texten sind gewollt; Backticks im sed-Muster sind wörtlich gemeint.
# shellcheck disable=SC1111,SC2016
# FamHub installieren oder aktualisieren – mit Docker, ohne den Quellcode.
# Fehlt Docker (Linux), wird es auf Nachfrage installiert: get.docker.com bzw. pacman (Arch), apk, zypper.
#
#   Docker schon da:   docker run --rm ghcr.io/kluth/famhub:latest cat /app/deploy/install.sh | bash
#   Frischer Server:   curl -fsSL <Adresse dieses Skripts> | bash      (siehe README)
#
# Erneut ausführen = aktualisieren (neues Image ziehen, .env bleibt erhalten).
#
# Ohne Rückfragen (z. B. für Skripte), alles über Umgebungsvariablen:
#   FAMHUB_DIR      Installationsordner            (Standard: ~/famhub)
#   FAMHUB_IMAGE    Docker-Image                   (Standard: ghcr.io/kluth/famhub:latest)
#   FAMHUB_ORIGIN   Adresse, unter der FamHub läuft (z. B. https://famhub.example.de)
#   FAMHUB_PORT     Port auf dem Server            (Standard: 3000)
#   FAMHUB_BIND     127.0.0.1 oder 0.0.0.0         (Standard: je nach Adresse)
#   CLOUDFLARE_TUNNEL_TOKEN  startet zusätzlich den Cloudflare Tunnel
#   FAMHUB_VOICE=1  Sprachsteuerung einrichten (Whisper-Dienst, ~3 GB), =0 nicht (Standard: nachfragen, sonst nein)
#   FAMHUB_INSTALL_DOCKER=0  Docker nie selbst installieren (Standard: nachfragen bzw. mit FAMHUB_YES=1 ja)
#   FAMHUB_REGISTRY_USER, FAMHUB_REGISTRY_TOKEN
#                   Anmeldung an ghcr.io für private Images (Token mit „read:packages“)
#   FAMHUB_SOURCE   Ordner mit docker-compose.yml statt der Kopie aus dem Image (Entwicklung/CI);
#                   liegt dort famhub-image.tar, wird das Image daraus geladen
#   FAMHUB_YES=1    keine Rückfragen, Standardwerte nehmen
set -euo pipefail

IMAGE="${FAMHUB_IMAGE:-ghcr.io/kluth/famhub:latest}"
DIR="${FAMHUB_DIR:-$HOME/famhub}"
PORT="${FAMHUB_PORT:-3000}"

say() { printf '\033[1;32m▸\033[0m %s\n' "$*"; }
warn() { printf '\033[1;33m!\033[0m %s\n' "$*" >&2; }
die() {
	printf '\033[1;31m✗\033[0m %s\n' "$*" >&2
	exit 1
}

# Fragen gehen ans Terminal, auch wenn das Skript per Pipe kommt
ask() {
	local prompt="$1" default="$2" answer=""
	if [[ "${FAMHUB_YES:-}" != "1" ]] && { exec 3</dev/tty; } 2>/dev/null; then
		printf '%s [%s]: ' "$prompt" "$default" >/dev/tty
		IFS= read -r answer <&3 || true
		exec 3<&-
	fi
	printf '%s' "${answer:-$default}"
}

# Ja/Nein-Frage, Standard „Ja“. Ohne Terminal oder mit FAMHUB_YES=1: Ja.
confirm() {
	local answer
	answer="$(ask "$1 (J/n)" J)"
	[[ "$answer" =~ ^[JjYy]$ ]]
}

# Ja/Nein-Frage, Standard „Nein“. Ohne Terminal oder mit FAMHUB_YES=1: Nein.
confirm_no() {
	local answer
	answer="$(ask "$1 (j/N)" N)"
	[[ "$answer" =~ ^[JjYy]$ ]]
}

# Wert in .env setzen (vorhandene Zeile ersetzen oder anhängen)
set_env() {
	local key="$1" value="$2"
	if grep -q "^$key=" .env; then
		sed -i.bak "s|^$key=.*|$key=$value|" .env && rm -f .env.bak
	else
		echo "$key=$value" >>.env
	fi
}

# Sprachsteuerung: Whisper-Dienst (Profil voice) zuschalten
enable_voice() {
	local profiles
	profiles="$(grep '^COMPOSE_PROFILES=' .env | cut -d= -f2- || true)"
	[[ ",$profiles," == *,voice,* ]] || profiles="${profiles:+$profiles,}voice"
	set_env COMPOSE_PROFILES "$profiles"
	set_env VOICE_STT_URL "http://whisper:8000"
}

# Geheime Eingabe (Token) ohne Echo
ask_secret() {
	local prompt="$1" answer=""
	if { exec 3</dev/tty; } 2>/dev/null; then
		printf '%s: ' "$prompt" >/dev/tty
		IFS= read -rs answer <&3 || true
		printf '\n' >/dev/tty
		exec 3<&-
	fi
	printf '%s' "$answer"
}

has_tty() { [[ "${FAMHUB_YES:-}" != "1" ]] && { : </dev/tty; } 2>/dev/null; }

random_secret() {
	if command -v openssl >/dev/null 2>&1; then
		openssl rand -hex 24
	else
		LC_ALL=C tr -dc 'a-zA-Z0-9' </dev/urandom | head -c 48
	fi
}

lan_ip() {
	local ip=""
	if command -v hostname >/dev/null 2>&1; then ip="$(hostname -I 2>/dev/null | awk '{print $1}')"; fi
	if [[ -z "$ip" ]] && command -v ip >/dev/null 2>&1; then
		ip="$(ip route get 1.1.1.1 2>/dev/null | awk '{for (i = 1; i < NF; i++) if ($i == "src") print $(i + 1)}')"
	fi
	printf '%s' "${ip:-localhost}"
}

# --- Docker ------------------------------------------------------------------
SUDO=""
if [[ $EUID -ne 0 ]] && command -v sudo >/dev/null 2>&1; then SUDO="sudo"; fi

need_root() {
	[[ $EUID -eq 0 || -n "$SUDO" ]] || die "Dafür werden Root-Rechte gebraucht, aber sudo fehlt. Skript als root ausführen."
}

may_install_docker() {
	[[ "${FAMHUB_INSTALL_DOCKER:-}" != "0" ]] || die "$1 fehlt (FAMHUB_INSTALL_DOCKER=0). Anleitung: https://docs.docker.com/engine/install/"
	[[ "$(uname -s)" == "Linux" ]] || die "$1 fehlt. Bitte Docker Desktop installieren: https://docs.docker.com/get-docker/"
	confirm "$1 fehlt. Jetzt installieren?" || die "Ohne $1 geht es nicht. Anleitung: https://docs.docker.com/engine/install/"
	need_root
}

download() {
	if command -v curl >/dev/null 2>&1; then
		curl -fsSL "$1" -o "$2"
	elif command -v wget >/dev/null 2>&1; then
		wget -qO "$2" "$1"
	else
		die "Zum Herunterladen wird curl oder wget gebraucht."
	fi
}

# Distribution und ihre Verwandten aus /etc/os-release, z. B. „manjaro arch“
os_ids() { (
	# shellcheck disable=SC1091
	. /etc/os-release 2>/dev/null || true
	printf '%s %s' "${ID:-}" "${ID_LIKE:-}"
); }

install_docker() {
	local script
	case " $(os_ids) " in
	# get.docker.com kennt nur Debian/Ubuntu/Raspbian/Fedora/CentOS/RHEL – die übrigen über ihre Pakete
	*" arch "* | *" archarm "*)
		say "Installiere Docker und das Compose-Plugin mit pacman …"
		$SUDO pacman -S --needed --noconfirm docker docker-compose ||
			die "pacman konnte Docker nicht installieren. System erst aktualisieren (sudo pacman -Syu), dann das Skript erneut starten."
		;;
	*" alpine "*)
		say "Installiere Docker und das Compose-Plugin mit apk …"
		$SUDO apk add docker docker-cli-compose
		;;
	*" opensuse"* | *" suse "*)
		say "Installiere Docker und Compose mit zypper …"
		$SUDO zypper --non-interactive install docker docker-compose
		;;
	*)
		script="$(mktemp)"
		say "Installiere Docker Engine, CLI und Compose-Plugin (get.docker.com) …"
		download https://get.docker.com "$script"
		$SUDO sh "$script"
		rm -f "$script"
		;;
	esac
}

install_compose_plugin() {
	say "Installiere das Docker-Compose-Plugin …"
	if command -v apt-get >/dev/null 2>&1; then
		$SUDO apt-get update -qq
		$SUDO apt-get install -y -qq docker-compose-plugin || $SUDO apt-get install -y -qq docker-compose-v2
	elif command -v dnf >/dev/null 2>&1; then
		$SUDO dnf install -y docker-compose-plugin
	elif command -v yum >/dev/null 2>&1; then
		$SUDO yum install -y docker-compose-plugin
	elif command -v zypper >/dev/null 2>&1; then
		$SUDO zypper --non-interactive install docker-compose
	elif command -v pacman >/dev/null 2>&1; then
		$SUDO pacman -S --noconfirm docker-compose
	elif command -v apk >/dev/null 2>&1; then
		$SUDO apk add docker-cli-compose
	else
		die "Compose-Plugin bitte von Hand installieren: https://docs.docker.com/compose/install/linux/"
	fi
}

start_docker() {
	say "Starte den Docker-Dienst …"
	if command -v systemctl >/dev/null 2>&1 && [[ -d /run/systemd/system ]]; then
		$SUDO systemctl enable --now docker
	elif command -v service >/dev/null 2>&1; then
		$SUDO service docker start
	elif command -v rc-service >/dev/null 2>&1; then
		$SUDO rc-update add docker default >/dev/null 2>&1 || true
		$SUDO rc-service docker start
	else
		# Ohne Init-System (Container, WSL ohne systemd): dockerd direkt, läuft bis zum Neustart
		warn "Kein Init-System gefunden – starte dockerd direkt (Log: /var/log/docker.log)."
		$SUDO sh -c 'nohup dockerd >/var/log/docker.log 2>&1 &'
	fi
	for _ in $(seq 1 30); do
		$SUDO docker info >/dev/null 2>&1 && return 0
		sleep 1
	done
	return 1
}

if ! command -v docker >/dev/null 2>&1; then
	may_install_docker "Docker"
	install_docker
	command -v docker >/dev/null 2>&1 || die "Docker-Installation fehlgeschlagen."
fi
if ! docker compose version >/dev/null 2>&1; then
	may_install_docker "Das Docker-Compose-Plugin"
	install_compose_plugin
	docker compose version >/dev/null 2>&1 || die "Compose-Plugin-Installation fehlgeschlagen."
fi

# Läuft der Dienst, und dürfen wir ihn nutzen? Notfalls über sudo.
if ! docker info >/dev/null 2>&1; then
	if ! { [[ -n "$SUDO" ]] && $SUDO docker info >/dev/null 2>&1; }; then
		need_root
		start_docker || die "Der Docker-Dienst startet nicht. Prüfen mit: sudo systemctl status docker (bzw. /var/log/docker.log)"
	fi
	if ! docker info >/dev/null 2>&1; then
		# Eigener Benutzer darf (noch) nicht: für diesen Lauf sudo nehmen, für später die Gruppe „docker“
		DOCKER_BIN="$(command -v docker)"
		docker() { sudo -- "$DOCKER_BIN" "$@"; }
		user="${SUDO_USER:-${USER:-$(id -un)}}"
		if [[ "$user" != "root" ]] && ! grep -qw docker <<<"$(id -nG "$user")"; then
			$SUDO usermod -aG docker "$user" &&
				warn "$user ist jetzt in der Gruppe „docker“. Nach dem nächsten Anmelden geht docker ohne sudo."
		fi
	fi
fi
say "Docker $(docker version --format '{{.Server.Version}}' 2>/dev/null || echo '?'), Compose $(docker compose version --short 2>/dev/null || echo '?')"

registry_login() {
	local registry="${IMAGE%%/*}" user="${FAMHUB_REGISTRY_USER:-}" token="${FAMHUB_REGISTRY_TOKEN:-}"
	if [[ -z "$token" ]]; then
		has_tty || return 1
		warn "Das Image ist privat. Anmeldung an $registry (GitHub-Token mit „read:packages“):"
		user="$(ask 'GitHub-Benutzername' "${user:-}")"
		token="$(ask_secret 'Token')"
	fi
	[[ -n "$user" && -n "$token" ]] || return 1
	docker login "$registry" -u "$user" --password-stdin <<<"$token"
}

mkdir -p "$DIR"
cd "$DIR"
say "Installationsordner: $DIR"

# --- Image und Compose-Datei -------------------------------------------------
if [[ -n "${FAMHUB_SOURCE:-}" ]]; then
	say "Nutze lokales Image $IMAGE und Dateien aus $FAMHUB_SOURCE"
	if [[ -f "$FAMHUB_SOURCE/famhub-image.tar" ]]; then docker load -i "$FAMHUB_SOURCE/famhub-image.tar"; fi
	docker image inspect "$IMAGE" >/dev/null 2>&1 || die "Image $IMAGE gibt es lokal nicht."
	cp "$FAMHUB_SOURCE/docker-compose.yml" docker-compose.yml.new
	cp "$FAMHUB_SOURCE/.env.example" .env.example
else
	say "Lade $IMAGE …"
	if ! docker pull "$IMAGE"; then
		if ! { registry_login && docker pull "$IMAGE"; }; then
			die "Image nicht ladbar. Bei einem privaten Repository vorher anmelden:
  echo <TOKEN> | docker login ghcr.io -u <github-name> --password-stdin
(Token mit dem Recht „read:packages“ unter GitHub → Settings → Developer settings → Tokens)"
		fi
	fi
	docker run --rm "$IMAGE" cat /app/deploy/docker-compose.yml >docker-compose.yml.new
	docker run --rm "$IMAGE" cat /app/deploy/.env.example >.env.example
fi

# Ohne Quellcode gibt es nichts zu bauen: `build:` aus der Kopie entfernen
sed -i.bak -e '/^    build: \.$/d' -e '/Nur für `docker compose up --build`/d' docker-compose.yml.new
rm -f docker-compose.yml.new.bak

if [[ -f docker-compose.yml ]] && ! cmp -s docker-compose.yml docker-compose.yml.new; then
	cp docker-compose.yml "docker-compose.yml.bak-$(date +%Y%m%d%H%M%S)"
	warn "docker-compose.yml wurde aktualisiert, die alte Fassung liegt daneben (.bak-…)."
fi
mv docker-compose.yml.new docker-compose.yml

# --- .env beim ersten Mal anlegen -------------------------------------------
if [[ -f .env ]]; then
	say ".env vorhanden – Einstellungen bleiben, wie sie sind."
	# Bei einer anderen Image-Angabe diese übernehmen
	if [[ -n "${FAMHUB_IMAGE:-}" ]]; then
		set_env FAMHUB_IMAGE "$IMAGE"
	fi
	if [[ "${FAMHUB_VOICE:-}" == "1" ]] && ! grep -q '^VOICE_STT_URL=.' .env; then
		enable_voice
		say "Sprachsteuerung zugeschaltet (Whisper-Dienst)."
	fi
else
	default_origin="http://$(lan_ip):$PORT"
	origin="${FAMHUB_ORIGIN:-$(ask 'Unter welcher Adresse öffnet ihr FamHub? (https://… mit Cloudflare, sonst http://IP:Port)' "$default_origin")}"
	origin="${origin%/}"
	[[ "$origin" =~ ^https?://[^/]+$ ]] || die "Ungültige Adresse: $origin (Beispiel: https://famhub.example.de)"

	tunnel="${CLOUDFLARE_TUNNEL_TOKEN-}"
	if [[ -z "$tunnel" && "$origin" == https://* && -z "${FAMHUB_ORIGIN:-}" ]]; then
		tunnel="$(ask 'Cloudflare-Tunnel-Token (leer lassen, wenn ihr keinen Tunnel nutzt)' '')"
	fi

	voice="${FAMHUB_VOICE:-}"
	if [[ -z "$voice" ]]; then
		voice=0
		confirm_no 'Sprachsteuerung am Tablet einrichten? (lädt ~3 GB, braucht ~1,5 GB RAM)' && voice=1
	fi

	if [[ -n "${FAMHUB_BIND:-}" ]]; then
		bind="$FAMHUB_BIND"
	elif [[ -n "$tunnel" || "$origin" == http://localhost* || "$origin" == http://127.0.0.1* ]]; then
		bind="127.0.0.1"
	else
		bind="0.0.0.0"
	fi

	umask 077
	{
		echo "# Erzeugt von install.sh am $(date '+%Y-%m-%d %H:%M'). Alle Optionen: siehe .env.example"
		echo "POSTGRES_PASSWORD=$(random_secret)"
		echo "FAMHUB_ORIGIN=$origin"
		echo "FAMHUB_IMAGE=$IMAGE"
		echo "FAMHUB_PORT=$PORT"
		echo "FAMHUB_BIND=$bind"
		echo "CLOUDFLARE_TUNNEL_TOKEN=$tunnel"
		echo "COMPOSE_PROFILES=$([[ -n "$tunnel" ]] && echo tunnel)"
		# Ohne Cloudflare gibt es den Header nicht; FamHub nimmt dann die Verbindungsadresse
		[[ -n "$tunnel" ]] || echo "ADDRESS_HEADER="
		echo "BACKUP_KEEP_DAYS=14"
	} >.env
	umask 022
	if [[ "$voice" == "1" ]]; then enable_voice; fi
	say ".env angelegt (Datenbank-Passwort zufällig erzeugt)."
	if [[ "$origin" == http://* && "$origin" != http://localhost* ]]; then
		warn "Ohne https funktionieren Push-Mitteilungen und „Als App installieren“ nicht. Für alles andere reicht es."
	fi
fi

# --- Starten -----------------------------------------------------------------
say "Starte FamHub …"
docker compose pull --quiet --ignore-pull-failures db backup >/dev/null 2>&1 || true
if ! docker compose up -d --remove-orphans; then
	docker compose logs --tail 50 app >&2 || true
	die "Start fehlgeschlagen. Die Logs der App stehen oben (vollständig: cd $DIR && docker compose logs app)."
fi

wait_healthy() {
	local cid
	cid="$(docker compose ps -q app)"
	for _ in $(seq 1 90); do
		status="$(docker inspect -f '{{if .State.Health}}{{.State.Health.Status}}{{end}}' "$cid" 2>/dev/null || true)"
		[[ "$status" == "healthy" ]] && return 0
		sleep 2
	done
	docker compose logs --tail 50 app >&2 || true
	die "FamHub ist nicht hochgekommen (Status: ${status:-unbekannt}). Logs: docker compose logs app"
}

setup_link() {
	docker compose logs --no-log-prefix app 2>/dev/null | grep -o 'setup?token=[A-Za-z0-9_-]*' | tail -n 1 || true
}

say "Warte, bis FamHub bereit ist …"
wait_healthy

origin="$(grep '^FAMHUB_ORIGIN=' .env | cut -d= -f2-)"
token=""
# Den Einrichtungslink nur zeigen, solange noch kein Konto existiert
login_page="$(docker compose exec -T app wget -qO- http://127.0.0.1:3000/login 2>/dev/null || true)"
if grep -q 'noch nicht eingerichtet' <<<"$login_page"; then
	token="$(setup_link)"
	if [[ -z "$token" ]]; then
		# Der Link steht nur im Log des aktuellen App-Prozesses; ein Neustart schreibt einen neuen
		say "Erzeuge einen neuen Einrichtungslink …"
		docker compose restart app >/dev/null
		wait_healthy
		token="$(setup_link)"
	fi
	[[ -n "$token" ]] || warn "Kein Einrichtungslink gefunden. Anzeigen: cd $DIR && docker compose restart app && docker compose logs app | grep setup"
fi
echo
say "FamHub läuft: $origin"
if [[ -n "$token" ]]; then
	say "Erstes Konto anlegen: $origin/$token"
fi
cat <<EOF

  Ordner:       $DIR
  Logs:         cd $DIR && docker compose logs -f app
  Stoppen:      cd $DIR && docker compose down
  Aktualisieren: dieses Skript erneut ausführen
  Backups:      $DIR/backups (täglich)

EOF
if grep -q '^VOICE_STT_URL=.' .env; then
	say "Sprachsteuerung: in FamHub unter Einstellungen einschalten. Beim ersten Sprachbefehl lädt"
	say "der Whisper-Dienst sein Modell (~500 MB) – die erste Antwort kann ein paar Minuten dauern."
fi
