#!/usr/bin/env bash
# Deutsche Anführungszeichen „…“ in Texten sind gewollt; Backticks im sed-Muster sind wörtlich gemeint.
# shellcheck disable=SC1111,SC2016
# FamHub installieren oder aktualisieren – mit Docker, ohne den Quellcode.
# Fehlt Docker (Linux), wird es auf Nachfrage installiert: get.docker.com bzw. pacman (Arch), apk, zypper.
#
#   Docker schon da:   docker run --rm --pull always ghcr.io/kluth/famhub:latest cat /app/deploy/install.sh | bash
#   Frischer Server:   curl -fsSL <Adresse dieses Skripts> | bash      (siehe README)
#
# Erneut ausführen = aktualisieren (neues Image ziehen, .env bleibt erhalten).
#
# Ohne Rückfragen (z. B. für Skripte), alles über Umgebungsvariablen:
#   FAMHUB_DIR      Installationsordner            (Standard: ~/famhub)
#   FAMHUB_IMAGE    Docker-Image                   (Standard: ghcr.io/kluth/famhub:latest)
#   FAMHUB_ORIGIN   Adresse, unter der FamHub läuft (z. B. https://famhub.example.de)
#   FAMHUB_PORT     Port auf dem Server            (Standard: 3000)
#   FAMHUB_BIND     127.0.0.1 oder 0.0.0.0         (Standard: je nach Zugang)
#   FAMHUB_TUNNEL   Zugang von außen: none (nur Heimnetz), cloudflare oder tailscale
#                   (Standard: nachfragen; bei einer vorhandenen .env bleibt er, wie er ist)
#   CLOUDFLARE_API_TOKEN     legt den Cloudflare Tunnel samt DNS-Eintrag selbst an (Adresse aus
#                            FAMHUB_ORIGIN; Rechte: Konto → Cloudflare Tunnel → Bearbeiten, Zone → DNS → Bearbeiten)
#   CLOUDFLARE_TUNNEL_TOKEN  oder: Token eines im Dashboard angelegten Tunnels
#   CLOUDFLARE_REPLACE_DNS=1 vorhandenen DNS-Eintrag für die Adresse durch den Tunnel ersetzen
#   TAILSCALE_AUTHKEY        Tailscale Funnel: Auth-Key (tskey-auth-…), Adresse kommt von Tailscale
#   TAILSCALE_HOSTNAME       Gerätename im Tailnet  (Standard: famhub)
#   FAMHUB_VOICE=1  Sprachsteuerung einrichten (Whisper-Dienst, ~3 GB), =0 nicht (Standard: nachfragen, sonst nein)
#   FAMHUB_INSTALL_DOCKER=0  Docker nie selbst installieren (Standard: nachfragen bzw. mit FAMHUB_YES=1 ja)
#   FAMHUB_REGISTRY_USER, FAMHUB_REGISTRY_TOKEN
#                   Anmeldung an ghcr.io für private Images (Token mit „read:packages“)
#   FAMHUB_SOURCE   Ordner mit docker-compose.yml statt der Kopie aus dem Image (Entwicklung/CI);
#                   liegt dort famhub-image.tar, wird das Image daraus geladen
#   FAMHUB_YES=1    keine Rückfragen, Standardwerte nehmen
set -euo pipefail
# Nach dem Neustart mit dem frischen Skript (siehe unten) die Kopie wieder aufräumen
if [[ -f "${FAMHUB_INSTALL_FRESH:-}" ]]; then trap 'rm -f "$FAMHUB_INSTALL_FRESH"' EXIT; fi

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
		if [[ -n "$default" ]]; then
			printf '%s [%s]: ' "$prompt" "$default" >/dev/tty
		else
			printf '%s: ' "$prompt" >/dev/tty
		fi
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

# Wert aus .env lesen (leer, wenn nicht gesetzt)
env_get() { grep "^$1=" .env 2>/dev/null | tail -n 1 | cut -d= -f2- || true; }

# Compose-Profil in .env ein- oder ausschalten: set_profile voice on|off
set_profile() {
	local name="$1" state="$2" profiles="" p
	local -a list
	IFS=, read -ra list <<<"$(env_get COMPOSE_PROFILES)"
	for p in ${list[@]+"${list[@]}"}; do
		[[ -n "$p" && "$p" != "$name" ]] && profiles="${profiles:+$profiles,}$p"
	done
	[[ "$state" == on ]] && profiles="${profiles:+$profiles,}$name"
	set_env COMPOSE_PROFILES "$profiles"
}

has_profile() { [[ ",$(env_get COMPOSE_PROFILES)," == *",$1,"* ]]; }

# Sprachsteuerung: Whisper-Dienst (Profil voice) zuschalten
enable_voice() {
	set_profile voice on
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
	# Kam dieses Skript aus einem älteren, zwischengespeicherten Image? Einmal mit dem Skript
	# aus dem eben geladenen Image neu starten, damit Skript und Image zusammenpassen.
	if [[ -z "${FAMHUB_INSTALL_FRESH:-}" ]]; then
		fresh="$(mktemp)"
		if docker run --rm "$IMAGE" cat /app/deploy/install.sh >"$fresh" 2>/dev/null && [[ -s "$fresh" ]]; then
			FAMHUB_INSTALL_FRESH="$fresh" exec bash "$fresh"
		fi
		rm -f "$fresh"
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

# --- Zugang von außen (HTTPS-Tunnel) ----------------------------------------
# Ergebnis des Assistenten, von apply_access in .env geschrieben
TUNNEL="" ORIGIN="" CF_TOKEN="" TS_KEY="" TS_HOST=""

tty_say() { printf '%s\n' "$@" >/dev/tty; }

# Welcher Zugang? Aus den Umgebungsvariablen oder per Menü.
choose_tunnel() {
	local choice
	if [[ -n "${FAMHUB_TUNNEL:-}" ]]; then
		case "$FAMHUB_TUNNEL" in
		none | cloudflare | tailscale) printf '%s' "$FAMHUB_TUNNEL" ;;
		*) die "FAMHUB_TUNNEL=$FAMHUB_TUNNEL – erlaubt sind none, cloudflare, tailscale." ;;
		esac
		return
	fi
	if [[ -n "${CLOUDFLARE_TUNNEL_TOKEN:-}${CLOUDFLARE_API_TOKEN:-}" ]]; then
		echo cloudflare
	elif [[ -n "${TAILSCALE_AUTHKEY:-}" ]]; then
		echo tailscale
	elif [[ -n "${FAMHUB_ORIGIN:-}" ]] || ! has_tty; then
		echo none
	else
		tty_say "" \
			"Wie soll FamHub erreichbar sein?" \
			"  1) Nur im Heimnetz – http://$(lan_ip):$PORT" \
			"     Push-Mitteilungen, „Als App installieren“ und Google Kalender gehen dann nicht." \
			"  2) Sicher von überall per Cloudflare Tunnel – https://famhub.eure-domain.de" \
			"     Braucht eine eigene Domain bei Cloudflare (kostenloses Konto reicht)." \
			"  3) Sicher von überall per Tailscale Funnel – https://famhub.<name>.ts.net" \
			"     Ohne eigene Domain, kostenloses Tailscale-Konto reicht." \
			"  Beide Tunnel brauchen keine Portfreigabe am Router (geht auch mit DS-Lite)." ""
		choice="$(ask 'Auswahl' 1)"
		case "$choice" in
		2) echo cloudflare ;;
		3) echo tailscale ;;
		*) echo none ;;
		esac
	fi
}

valid_origin() { [[ "$1" =~ ^https?://[^/]+$ ]]; }

setup_none() {
	local default_origin
	default_origin="http://$(lan_ip):$PORT"
	ORIGIN="${FAMHUB_ORIGIN:-$(ask 'Unter welcher Adresse öffnet ihr FamHub im Heimnetz?' "$default_origin")}"
	ORIGIN="${ORIGIN%/}"
	valid_origin "$ORIGIN" || die "Ungültige Adresse: $ORIGIN (Beispiel: http://192.168.1.10:3000)"
}

# Tunnel über die Cloudflare-API anlegen (Hilfsskript im Image), setzt CF_TOKEN
cf_create_tunnel() {
	local host="$1" api="$2" envfile out rc replace="${CLOUDFLARE_REPLACE_DNS:-0}"
	envfile="$(mktemp)"
	while :; do
		# Über eine Datei, damit der Token weder in der Prozessliste steht noch an sudo scheitert
		{
			echo "CLOUDFLARE_API_TOKEN=$api"
			echo "CLOUDFLARE_REPLACE_DNS=$replace"
			[[ -z "${CLOUDFLARE_API_URL:-}" ]] || echo "CLOUDFLARE_API_URL=$CLOUDFLARE_API_URL"
		} >"$envfile"
		say "Richte den Cloudflare Tunnel für $host ein …"
		rc=0
		out="$(docker run --rm --env-file "$envfile" "$IMAGE" node /app/deploy/cloudflare-tunnel.mjs "$host")" || rc=$?
		if [[ $rc -eq 3 && "$replace" != "1" ]] && confirm_no "Den vorhandenen Eintrag durch den Tunnel ersetzen?"; then
			replace=1
			continue
		fi
		break
	done
	rm -f "$envfile"
	case $rc in
	0) CF_TOKEN="$(tail -n 1 <<<"$out")" ;;
	3) die "Abgebrochen: Der DNS-Eintrag für $host bleibt. Andere Adresse wählen oder mit CLOUDFLARE_REPLACE_DNS=1 ersetzen." ;;
	*) die "Der Tunnel ließ sich nicht anlegen (Meldung oben)." ;;
	esac
}

# Tunnel-Token aus dem Dashboard; darf auch der ganze „cloudflared … install <token>“-Befehl sein
ask_tunnel_token() {
	local input token
	for _ in 1 2 3; do
		input="$(ask_secret 'Tunnel-Token (oder den ganzen angezeigten Befehl)')"
		token="${input##* }"
		if [[ "$token" =~ ^eyJ[A-Za-z0-9+/=_-]{40,}$ ]]; then
			printf '%s' "$token"
			return 0
		fi
		warn "Das sieht nicht wie ein Tunnel-Token aus (beginnt mit „eyJ“ und ist sehr lang)."
	done
	die "Kein gültiges Tunnel-Token."
}

setup_cloudflare() {
	local host="" mode api
	if [[ -n "${FAMHUB_ORIGIN:-}" ]]; then
		host="${FAMHUB_ORIGIN#https://}"
		host="${host%/}"
		[[ "$FAMHUB_ORIGIN" == https://* ]] || die "Mit Cloudflare Tunnel muss FAMHUB_ORIGIN mit https:// beginnen."
	elif has_tty; then
		tty_say "" "Die Adresse ist eine Subdomain eurer Domain bei Cloudflare, z. B. famhub.eure-domain.de." \
			"(Eine Ebene unter der Domain – dafür gibt es das Zertifikat von Cloudflare kostenlos.)"
		while [[ -z "$host" ]]; do
			host="$(ask 'Adresse für FamHub (ohne https://)' '')"
			host="${host#https://}"
			host="${host%/}"
			host="$(tr '[:upper:]' '[:lower:]' <<<"$host")"
			[[ "$host" =~ ^[a-z0-9-]+(\.[a-z0-9-]+)+$ ]] || {
				warn "Bitte eine Adresse wie famhub.eure-domain.de eingeben."
				host=""
			}
		done
	else
		die "Für den Cloudflare Tunnel ohne Rückfragen FAMHUB_ORIGIN=https://… setzen."
	fi
	ORIGIN="https://$host"

	if [[ -n "${CLOUDFLARE_TUNNEL_TOKEN:-}" ]]; then
		CF_TOKEN="$CLOUDFLARE_TUNNEL_TOKEN"
		return
	fi
	if [[ -n "${CLOUDFLARE_API_TOKEN:-}" ]]; then
		mode=auto
	elif has_tty; then
		tty_say "" "Wie soll der Tunnel entstehen?" \
			"  1) Automatisch – ihr erstellt nur einen API-Token, den Rest erledigt dieses Skript" \
			"  2) Ich habe den Tunnel schon im Cloudflare-Dashboard angelegt und habe das Token" ""
		mode="$([[ "$(ask 'Auswahl' 1)" == 2 ]] && echo manual || echo auto)"
	else
		die "Für den Cloudflare Tunnel ohne Rückfragen CLOUDFLARE_API_TOKEN oder CLOUDFLARE_TUNNEL_TOKEN setzen."
	fi

	if [[ "$mode" == auto ]]; then
		api="${CLOUDFLARE_API_TOKEN:-}"
		if [[ -z "$api" ]]; then
			tty_say "" "API-Token erstellen:" \
				"  1. https://dash.cloudflare.com/profile/api-tokens öffnen → „Token erstellen“" \
				"  2. Unten „Benutzerdefiniertes Token erstellen“ → „Erste Schritte“" \
				"  3. Berechtigungen (mit „Weitere hinzufügen“):" \
				"       Konto  → Cloudflare Tunnel → Bearbeiten" \
				"       Zone   → DNS               → Bearbeiten" \
				"  4. Zonenressourcen: Einschließen → Bestimmte Zone → ${host#*.}" \
				"  5. „Weiter zur Zusammenfassung“ → „Token erstellen“ und kopieren" \
				"  Der Token wird nur jetzt gebraucht und nicht gespeichert; danach dürft ihr ihn löschen." ""
			api="$(ask_secret 'API-Token')"
		fi
		[[ -n "$api" ]] || die "Kein API-Token eingegeben."
		cf_create_tunnel "$host" "$api"
	else
		tty_say "" "Im Cloudflare-Dashboard:" \
			"  1. Zero Trust → Networks → Tunnels → „Create a tunnel“ → Cloudflared, Name z. B. famhub" \
			"  2. Bei „Install and run connector“ den angezeigten Befehl kopieren (enthält das Token)" \
			"  3. Weiter zu „Public Hostname“: Subdomain/Domain = $host," \
			"     Service: Type HTTP, URL app:3000 → speichern" ""
		CF_TOKEN="$(ask_tunnel_token)"
	fi
}

setup_tailscale() {
	TS_KEY="${TAILSCALE_AUTHKEY:-}"
	if [[ -z "$TS_KEY" ]]; then
		has_tty || die "Für Tailscale ohne Rückfragen TAILSCALE_AUTHKEY setzen."
		tty_say "" "Tailscale einrichten (einmalig, kostenlos für private Nutzung):" \
			"  1. Konto anlegen: https://login.tailscale.com/start" \
			"  2. https://login.tailscale.com/admin/dns → „MagicDNS“ und darunter „HTTPS Certificates“ aktivieren" \
			"  3. https://login.tailscale.com/admin/settings/keys → „Generate auth key…“ → „Generate key“" \
			"     (einmal nutzbar reicht) und den Key kopieren" \
			"  Funnel ist bei neuen Tailnets erlaubt. Sonst unter Access controls das Attribut „funnel“ freigeben." ""
		for _ in 1 2 3; do
			TS_KEY="$(ask_secret 'Auth-Key (tskey-auth-…)')"
			[[ "$TS_KEY" == tskey-* ]] && break
			warn "Ein Auth-Key beginnt mit „tskey-“."
			TS_KEY=""
		done
		[[ -n "$TS_KEY" ]] || die "Kein gültiger Auth-Key."
	fi
	TS_HOST="${TAILSCALE_HOSTNAME:-$(ask 'Gerätename im Tailnet (wird Teil der Adresse)' famhub)}"
	TS_HOST="$(tr '[:upper:]' '[:lower:]' <<<"$TS_HOST")"
	[[ "$TS_HOST" =~ ^[a-z0-9]([a-z0-9-]*[a-z0-9])?$ ]] || die "Ungültiger Gerätename: $TS_HOST (nur a-z, 0-9 und -)"
	# Die echte Adresse (…ts.net) steht erst nach der Anmeldung fest, siehe tailscale_origin
	ORIGIN="$(env_get FAMHUB_ORIGIN)"
	[[ "$ORIGIN" == https://*.ts.net ]] || ORIGIN="http://$(lan_ip):$PORT"
}

# Assistent: setzt TUNNEL und die Werte dazu
configure_access() {
	TUNNEL="$(choose_tunnel)"
	case "$TUNNEL" in
	none) setup_none ;;
	cloudflare) setup_cloudflare ;;
	tailscale) setup_tailscale ;;
	esac
}

# Ergebnis des Assistenten in .env schreiben
apply_access() {
	local bind
	set_env FAMHUB_ORIGIN "$ORIGIN"
	case "$TUNNEL" in
	none)
		if [[ "$ORIGIN" == http://localhost* || "$ORIGIN" == http://127.0.0.1* ]]; then bind=127.0.0.1; else bind=0.0.0.0; fi
		set_profile tunnel off
		set_profile tailscale off
		# Ohne Tunnel gibt es keinen Header mit der Client-Adresse; FamHub nimmt die Verbindungsadresse
		set_env ADDRESS_HEADER ""
		;;
	cloudflare)
		bind=127.0.0.1
		set_env CLOUDFLARE_TUNNEL_TOKEN "$CF_TOKEN"
		set_profile tailscale off
		set_profile tunnel on
		set_env ADDRESS_HEADER CF-Connecting-IP
		;;
	tailscale)
		bind=127.0.0.1
		set_env TAILSCALE_AUTHKEY "$TS_KEY"
		set_env TAILSCALE_HOSTNAME "$TS_HOST"
		set_profile tunnel off
		set_profile tailscale on
		set_env ADDRESS_HEADER X-Forwarded-For
		;;
	esac
	# Mit Tunnel nur auf dem Server selbst: von außen und im Heimnetz geht es über https
	set_env FAMHUB_BIND "${FAMHUB_BIND:-$bind}"
	# Abgeschaltete Tunnel-Dienste stoppen
	has_profile tunnel || docker compose rm -sf cloudflared >/dev/null 2>&1 || true
	has_profile tailscale || docker compose rm -sf tailscale >/dev/null 2>&1 || true
}

current_tunnel() {
	if has_profile tunnel; then
		echo cloudflare
	elif has_profile tailscale; then
		echo tailscale
	else
		echo none
	fi
}

# --- .env anlegen bzw. ergänzen ---------------------------------------------
old_origin=""
if [[ -f .env ]]; then
	say ".env vorhanden – Einstellungen bleiben, wie sie sind."
	old_origin="$(env_get FAMHUB_ORIGIN)"
	# Bei einer anderen Image-Angabe diese übernehmen
	if [[ -n "${FAMHUB_IMAGE:-}" ]]; then
		set_env FAMHUB_IMAGE "$IMAGE"
	fi
	if [[ "${FAMHUB_VOICE:-}" == "1" ]] && ! grep -q '^VOICE_STT_URL=.' .env; then
		enable_voice
		say "Sprachsteuerung zugeschaltet (Whisper-Dienst)."
	fi
	# Sicherung, falls die Tunnel-Einrichtung unterwegs scheitert (siehe tailscale_abort)
	cp -p .env .env.vor-tunnel
	if [[ -n "${FAMHUB_TUNNEL:-}" ]]; then
		configure_access
		apply_access
	elif [[ "$(current_tunnel)" == none ]] && has_tty &&
		confirm_no "FamHub ist bisher nur im Heimnetz erreichbar ($old_origin). Jetzt sicheren Zugang von überall einrichten (HTTPS-Tunnel)?"; then
		configure_access
		if [[ "$TUNNEL" == none ]]; then
			say "Es bleibt beim Heimnetz."
		else
			apply_access
		fi
	fi
else
	configure_access

	voice="${FAMHUB_VOICE:-}"
	if [[ -z "$voice" ]]; then
		voice=0
		confirm_no 'Sprachsteuerung am Tablet einrichten? (lädt ~3 GB, braucht ~1,5 GB RAM)' && voice=1
	fi

	umask 077
	{
		echo "# Erzeugt von install.sh am $(date '+%Y-%m-%d %H:%M'). Alle Optionen: siehe .env.example"
		echo "POSTGRES_PASSWORD=$(random_secret)"
		echo "FAMHUB_IMAGE=$IMAGE"
		echo "FAMHUB_PORT=$PORT"
		echo "COMPOSE_PROFILES="
		echo "BACKUP_KEEP_DAYS=14"
	} >.env
	umask 022
	apply_access
	if [[ "$voice" == "1" ]]; then enable_voice; fi
	say ".env angelegt (Datenbank-Passwort zufällig erzeugt)."
	origin="$(env_get FAMHUB_ORIGIN)"
	if [[ "$TUNNEL" == none && "$origin" == http://* && "$origin" != http://localhost* ]]; then
		warn "Ohne https funktionieren Push-Mitteilungen und „Als App installieren“ nicht. Für alles andere reicht es."
		warn "Zugang von überall lässt sich jederzeit nachrüsten: dieses Skript erneut ausführen."
	fi
fi

# --- Starten -----------------------------------------------------------------
# Ohne Änderung braucht es die Sicherung nicht
if [[ -f .env.vor-tunnel ]] && cmp -s .env .env.vor-tunnel; then rm -f .env.vor-tunnel; fi

# Tailscale: erst anmelden, dann steht die Adresse (…ts.net) fest, mit der die App startet
ts_status() { docker compose exec -T tailscale tailscale status --json 2>/dev/null || true; }
json_str() { { grep -o "\"$1\": *\"[^\"]*\"" || true; } | head -n 1 | sed 's/.*: *"//; s/"$//'; }

# Anmeldung gescheitert: bei einer bestehenden Installation die alten Einstellungen zurück
tailscale_abort() {
	docker compose rm -sf tailscale >/dev/null 2>&1 || true
	if [[ -f .env.vor-tunnel ]] && ! grep -q '^COMPOSE_PROFILES=.*tailscale' .env.vor-tunnel; then
		mv .env.vor-tunnel .env
		warn "Einstellungen zurückgesetzt – FamHub läuft weiter wie bisher."
	fi
	die "$1"
}

tailscale_origin() {
	local st="" state="" dns key waited limit approve_hint=""
	say "Melde FamHub bei Tailscale an …"
	docker compose up -d tailscale >/dev/null
	while :; do
		waited=0
		while :; do
			st="$(ts_status)"
			state="$(json_str BackendState <<<"$st")"
			[[ "$state" == Running ]] && break 2
			limit=90
			if [[ "$state" == NeedsMachineAuth ]]; then
				# Tailnet mit Geräte-Freigabe: warten, bis jemand das Gerät freigibt
				limit=600
				if [[ -z "$approve_hint" ]]; then
					warn "Das Gerät muss in Tailscale noch freigegeben werden: https://login.tailscale.com/admin/machines"
					warn "Dort beim Gerät „$(env_get TAILSCALE_HOSTNAME)“ auf „Approve“ klicken – das Skript wartet bis zu 10 Minuten."
					approve_hint=1
				fi
			fi
			((waited < limit)) || break
			sleep 2
			waited=$((waited + 2))
		done
		docker compose logs --tail 20 tailscale >&2 || true
		warn "Die Anmeldung bei Tailscale klappt nicht (Status: ${state:-unbekannt}). Meist ist der Auth-Key abgelaufen oder schon benutzt."
		has_tty || tailscale_abort "Neuen Auth-Key erzeugen (https://login.tailscale.com/admin/settings/keys) und mit TAILSCALE_AUTHKEY=… FAMHUB_TUNNEL=tailscale erneut starten."
		key="$(ask_secret 'Neuer Auth-Key (leer = abbrechen)')"
		[[ -n "$key" ]] || tailscale_abort "Abgebrochen. Tailscale später einrichten: FAMHUB_TUNNEL=tailscale und das Skript erneut starten."
		set_env TAILSCALE_AUTHKEY "$key"
		docker compose up -d --force-recreate tailscale >/dev/null
	done
	dns="$(json_str DNSName <<<"$st")"
	dns="${dns%.}"
	[[ "$dns" == *.* ]] || tailscale_abort "Tailscale hat keine Adresse geliefert. Ist MagicDNS aktiviert? https://login.tailscale.com/admin/dns"
	if [[ "$(env_get FAMHUB_ORIGIN)" != "https://$dns" ]]; then
		set_env FAMHUB_ORIGIN "https://$dns"
		say "Adresse von Tailscale: https://$dns"
	fi
	if ! grep -q '"CertDomains"' <<<"$st"; then
		warn "HTTPS-Zertifikate sind im Tailnet noch aus. Bitte einschalten: https://login.tailscale.com/admin/dns"
	fi
}

say "Starte FamHub …"
docker compose pull --quiet --ignore-pull-failures db backup >/dev/null 2>&1 || true
if has_profile tailscale; then tailscale_origin; fi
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

origin="$(env_get FAMHUB_ORIGIN)"

# Mit Tunnel: kommt man über die https-Adresse wirklich bis zur App? (Abruf aus dem App-Container)
public_ok() {
	docker compose exec -T app node -e \
		'fetch(process.argv[1], { signal: AbortSignal.timeout(8000) }).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))' \
		"$1/healthz" >/dev/null 2>&1
}
reachable=""
if [[ "$(current_tunnel)" != none ]]; then
	say "Prüfe den Zugang über $origin (das erste Zertifikat kann etwas dauern) …"
	for _ in $(seq 1 24); do
		if public_ok "$origin"; then
			reachable=1
			break
		fi
		sleep 5
	done
	if [[ -n "$reachable" ]]; then
		say "Von überall erreichbar: $origin ✓"
	elif [[ "$(current_tunnel)" == cloudflare ]]; then
		warn "$origin antwortet noch nicht. Prüfen:"
		warn "  - Tunnel verbunden? cd $DIR && docker compose logs cloudflared"
		warn "  - Im Dashboard (Zero Trust → Networks → Tunnels) zeigt der Public Hostname auf HTTP app:3000?"
		warn "  - Neue DNS-Einträge brauchen manchmal ein paar Minuten."
	else
		warn "$origin antwortet noch nicht. Prüfen:"
		warn "  - https://login.tailscale.com/admin/dns: MagicDNS und HTTPS Certificates an?"
		warn "  - Funnel erlaubt? (Access controls, Attribut „funnel“) – cd $DIR && docker compose logs tailscale"
		warn "  - Neue Funnel-Adressen brauchen bis zu 10 Minuten, bis sie überall bekannt sind."
	fi
fi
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
case "$(current_tunnel)" in
cloudflare) access="von überall per Cloudflare Tunnel" ;;
tailscale) access="von überall per Tailscale Funnel" ;;
*) access="nur im Heimnetz (von überall: Skript erneut ausführen)" ;;
esac
cat <<EOF

  Zugang:       $access
  Ordner:       $DIR
  Logs:         cd $DIR && docker compose logs -f app
  Stoppen:      cd $DIR && docker compose down
  Aktualisieren: dieses Skript erneut ausführen
  Backups:      $DIR/backups (täglich)

EOF
if [[ -n "$old_origin" && "$old_origin" != "$origin" ]]; then
	warn "Neue Adresse: $origin (vorher $old_origin). Bitte beachten:"
	warn "  - Tablet: Kiosk-Seite unter der neuen Adresse öffnen und neu koppeln"
	warn "  - Handys: dort anmelden und die App von der neuen Adresse neu installieren"
	warn "  - Google Kalender: Weiterleitungs-URI in der Google Cloud Console anpassen (siehe /admin)"
fi
if grep -q '^VOICE_STT_URL=.' .env; then
	say "Sprachsteuerung: in FamHub unter Einstellungen einschalten. Beim ersten Sprachbefehl lädt"
	say "der Whisper-Dienst sein Modell (~500 MB) – die erste Antwort kann ein paar Minuten dauern."
fi
rm -f .env.vor-tunnel
