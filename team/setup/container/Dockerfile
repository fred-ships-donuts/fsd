# syntax=docker/dockerfile:1
#
# ══ fsd: the whole portable machine in a container ═══════════════════════════════════════════════════════
#
# ONE file only. It brings the tools, the services and the setup wizard (`fsd-setup`).
# Works on Linux, Windows and Mac, with an Intel/AMD (amd64) or ARM (arm64, like Apple M1-M4) processor.
# Tutorial for people who never used Docker: docs/CONTAINER-STEP-BY-STEP.md
#
# ── What the host needs ─────────────────────────────────────────────────────────────────────────────────
#   Windows and Mac: Docker Desktop (already ships BuildKit).
#   Linux: Docker Engine with the buildx plugin (the get.docker.com script already installs it).
#          On Ubuntu, with the docker.io package: `sudo apt install docker-buildx`.
#   Without BuildKit, the build fails: this file uses heredocs (COPY <<EOF), which only BuildKit understands.
#   Line endings: LF or CRLF (file saved on Windows), both work (tested). The scripts always come out
#   with LF. setup/container/.gitattributes keeps LF in a clone.
#
# ── Build and create (the same on any system, each command on a single line) ─────────────────────────
#   docker build -t fsd .
#   docker run -d --name fsd --hostname fsd-<computer-name> --restart unless-stopped --cap-add NET_ADMIN --device /dev/net/tun -v fsd-home:/home/fsd -v fsd-projects:/media/fsd/Projects fsd
#   docker exec -it fsd entrar          ← enters the machine (always through this command)
#   fsd-setup                           ← once inside: configures everything, only once
#
#   * The architecture is detected automatically: the image is built on the host itself, the right way for it.
#     A built image only works on hosts of the same architecture. To move it without rebuilding:
#     docker save fsd | gzip > fsd.tar.gz   →   on the other host: docker load -i fsd.tar.gz
#   * --hostname: one name per machine (fsd-notebook, fsd-work…). It becomes the name in Tailscale,
#     in Syncthing and in the SSH key, and it is what gets deleted on the hub if the machine is lost.
#   * Without /dev/net/tun (the host does not allow it): remove --cap-add and --device. Tailscale falls back by itself to
#     userspace mode (SOCKS5 proxy), and Syncthing and the tunnel go through it.
#   * The fsd-home (HOME) and fsd-projects (code) volumes keep everything. Deleting the container does not
#     delete anything. Deleting the volumes deletes everything. Without them, the logins disappear with each new container.
#   * Native team (FSD_NATIVE=1 in team.env; E6): the Bash of each role runs in the claude sandbox (bubblewrap), which hides the
#     subscription credential and leaves the internet open (F2.5). bubblewrap inside Docker needs three more options in
#     docker run: --security-opt seccomp=unconfined --security-opt apparmor=unconfined --security-opt systempaths=unconfined
#     (proven: without each one, the sandbox does not start and the session fails closed, without running a command). They loosen the
#     container's confinement from the host; sandbox.enableWeakerNestedSandbox avoids none of the three.
#   * Optional in docker run: -e TS_AUTHKEY=tskey-… (joins Tailscale without opening a link),
#     -e FSD_GIT_NAME=… -e FSD_GIT_EMAIL=… (otherwise they come from the GitHub account), -e FSD_HUB=<ip>.
#
# ── What fsd-setup does by itself, and what only you can do ────────────────────────────────────────
#   By itself: Tailscale; git config; clone of fsd and fsd-agents; shortcuts (fsd-sync-pair,
#   fsd-map); tunnel key; Syncthing pairing (starts in "receive only");
#   ai-memory MCP registration; npm ci, build and fsd-map build; final check.
#   You: (1) the GitHub login (`gh auth login`, which the setup opens); (2) the Claude login (`/login`);
#   (3) the secrets.tar.age password; (4) approve the machine in Tailscale (a link, or TS_AUTHKEY);
#   (5) paste, on the hub, the `fsd-accept …` line the setup shows. It authorizes the tunnel key and
#   pairs Syncthing on the hub side. The hub must trust the new machine, and only the hub can say so.
#   No secret is in the image: the keys, the tokens and the logins stay only in the fsd-home volume.
#
# ── Versions (the same as the hub's) ─────────────────────────────
# Changed on the hub? Change it here and rebuild. NODE_VERSION goes into the PATH by itself, but the statusline
# synced from the hub calls ~/.nvm/versions/node/v<version>/bin/node: change it on the hub and here together.
ARG NVM_VERSION=0.40.8
ARG NODE_VERSION=26.12.1
ARG CLAUDE_VERSION=2.1.322
ARG MAP_VERSION=0.29.0
ARG RTK_VERSION=1.1.0
ARG AIMEM_VERSION=3.4.3
ARG AGE_VERSION=1.3.2
# System: the base image by digest (the multi-arch index of ubuntu:24.04, amd64 and arm64) and apt read from
# snapshot.ubuntu.com at a fixed date, so every apt package comes out at that date's version in any build. The regular
# Ubuntu archive deletes old versions when an update comes out; the snapshot keeps them all. To update the system,
# change the date (and the digest, with `docker buildx imagetools inspect ubuntu:24.04`) and rebuild. Tailscale comes from
# its own repository, outside the snapshot, and is pinned by version.
ARG UBUNTU_IMAGE=ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391
ARG UBUNTU_SNAPSHOT=20261201T000000Z
ARG TAILSCALE_VERSION=1.106.4

# ══ stage 0: Ubuntu with apt pinned to the snapshot date ════════════════════════════════════════════
FROM ${UBUNTU_IMAGE} AS base
ARG UBUNTU_SNAPSHOT
ENV DEBIAN_FRONTEND=noninteractive
# The base image has no certificates, and the snapshot only answers over https. ca-certificates is installed with
# TLS verification off only for snapshot.ubuntu.com: integrity comes from the GPG signature of the indexes (the
# Ubuntu key is already in the image) and from the package hashes, as with apt over http. From then on TLS is checked.
RUN echo "APT::Snapshot \"$UBUNTU_SNAPSHOT\";" > /etc/apt/apt.conf.d/50fsd-snapshot \
 && apt-get -o Acquire::https::snapshot.ubuntu.com::Verify-Peer=false update \
 && apt-get -o Acquire::https::snapshot.ubuntu.com::Verify-Peer=false install -y --no-install-recommends ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# ══ stage 1: downloads and installs the tools in /opt/fsd ══════════════════════════════════════════════
FROM base AS tools
ARG TARGETARCH
ARG NVM_VERSION NODE_VERSION CLAUDE_VERSION MAP_VERSION RTK_VERSION AIMEM_VERSION AGE_VERSION UBUNTU_SNAPSHOT TAILSCALE_VERSION
RUN apt-get update && apt-get install -y --no-install-recommends curl xz-utils libatomic1 git \
 && rm -rf /var/lib/apt/lists/*
SHELL ["/bin/bash", "-o", "pipefail", "-c"]
RUN set -eux; O=/opt/fsd; ARCH="${TARGETARCH:-$(dpkg --print-architecture)}"; \
    case "$ARCH" in \
      amd64) A=x86_64;  R=x86_64-unknown-linux-musl;  G=amd64 ;; \
      arm64) A=aarch64; R=aarch64-unknown-linux-gnu;  G=arm64 ;; \
      *) echo "unsupported architecture: $ARCH (only amd64 and arm64)"; exit 1 ;; esac; \
    mkdir -p $O/bin $O/ai-memory /tmp/dl; \
    curl -fsSL "https://github.com/akitaonrails/ai-memory/releases/download/v$AIMEM_VERSION/ai-memory-linux-$A.tar.gz" | tar -xz -C $O/ai-memory; \
    rm -rf $O/ai-memory/docs $O/ai-memory/crates; \
    curl -fsSL "https://github.com/rtk-ai/rtk/releases/download/v$RTK_VERSION/rtk-$R.tar.gz" | tar -xz -C /tmp/dl; \
    install -m755 "$(find /tmp/dl -type f -name rtk | head -1)" $O/bin/rtk; \
    curl -fsSL "https://github.com/FiloSottile/age/releases/download/v$AGE_VERSION/age-v$AGE_VERSION-linux-$G.tar.gz" | tar -xz -C /tmp/dl; \
    install -m755 /tmp/dl/age/age /tmp/dl/age/age-keygen $O/bin/; \
    rm -rf /tmp/dl
# Node via nvm in /opt/fsd/nvm (one version only) + the fsd-map engine in /opt/fsd/map (outside the PATH); no caches.
RUN set -eux; export NVM_DIR=/opt/fsd/nvm; mkdir -p $NVM_DIR; \
    curl -fsSL "https://raw.githubusercontent.com/nvm-sh/nvm/v$NVM_VERSION/install.sh" | PROFILE=/dev/null bash; \
    . $NVM_DIR/nvm.sh; nvm install "$NODE_VERSION"; nvm alias default "$NODE_VERSION"; \
    npm i --prefix /opt/fsd/map --no-save --no-audit --no-fund "@trailhq/trail-code@$MAP_VERSION"; \
    npm cache clean --force; rm -rf $NVM_DIR/.cache $NVM_DIR/.git /root/.npm; \
    rm -rf $NVM_DIR/versions/node/v$NODE_VERSION/include   # C headers: only to compile native modules (fsd has none)
# Native Claude Code: installs in a temporary HOME and moves to /opt/fsd/claude.
RUN set -eux; export HOME=/tmp/h; mkdir -p $HOME; \
    curl -fsSL https://claude.ai/install.sh | bash -s "$CLAUDE_VERSION"; \
    mv $HOME/.local/share/claude /opt/fsd/claude; rm -rf $HOME; \
    echo "node=$NODE_VERSION claude=$CLAUDE_VERSION map=$MAP_VERSION rtk=$RTK_VERSION ai-memory=$AIMEM_VERSION age=$AGE_VERSION apt=$UBUNTU_SNAPSHOT tailscale=$TAILSCALE_VERSION" > /opt/fsd/VERSIONS; \
    echo "$NODE_VERSION" > /opt/fsd/NODE_VERSION; echo "$CLAUDE_VERSION" > /opt/fsd/CLAUDE_VERSION

# ══ stage 2: the final image ══════════════════════════════════════════════════════════════════════════
FROM base
ARG NODE_VERSION TAILSCALE_VERSION
ENV LANG=C.UTF-8 LC_ALL=C.UTF-8 \
    TERM=xterm-256color COLORTERM=truecolor \
    PATH=/home/fsd/.nvm/versions/node/v${NODE_VERSION}/bin:/home/fsd/.local/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin \
    FSD_REPO=/media/fsd/Projects/projetos/fred-ships-donuts \
    FSD_REPO_URL=https://github.com/fred-ships-donuts/fsd.git
# Values of YOUR installation (hub IP, Syncthing ID, user on the hub, private vault URL) are NOT
# in the image: they come from team.env, passed in `docker run --env-file team.env`. Template: setup/team.env.example

# System packages (gh 2.45.0, syncthing 1.27.2, tmux 3.4: Ubuntu 24.04 apt at the snapshot date, the same as the hub)
# + Tailscale at the TAILSCALE_VERSION version.
RUN apt-get update && apt-get install -y --no-install-recommends \
      curl gnupg git gh tmux jq python3 openssh-client syncthing supervisor \
      netcat-openbsd iptables iproute2 procps less sudo util-linux libatomic1 bubblewrap socat acl \
 && curl -fsSL https://pkgs.tailscale.com/stable/ubuntu/noble.noarmor.gpg -o /usr/share/keyrings/tailscale-archive-keyring.gpg \
 && curl -fsSL https://pkgs.tailscale.com/stable/ubuntu/noble.tailscale-keyring.list -o /etc/apt/sources.list.d/tailscale.list \
 && apt-get update && apt-get install -y --no-install-recommends "tailscale=$TAILSCALE_VERSION" \
 && apt-get purge -y gnupg && apt-get autoremove -y \
 && rm -rf /var/lib/apt/lists/* /var/cache/apt/* /var/log/apt /var/log/dpkg.log

# Same user as the hub (UID/GID 1000). The image ships "ubuntu" with UID 1000: it is removed first.
RUN userdel -r ubuntu \
 && groupadd -g 1000 fsd && useradd -m -u 1000 -g 1000 -s /bin/bash fsd \
 && printf '%s\n' 'fsd ALL=(root) NOPASSWD: /usr/bin/tailscale up *, /usr/bin/tailscale status, /usr/bin/tailscale status *, /usr/bin/tailscale ip, /usr/bin/tailscale ip *' > /etc/sudoers.d/fsd-tailscale \
 && mkdir -p /media/fsd/Projects/projetos /var/log/fsd /run/tailscale \
 && chown -R 1000:1000 /media/fsd

COPY --from=tools --chown=1000:1000 /opt/fsd /opt/fsd

# ── fsd-entrypoint: the container's first program (root) ────────────────────────────────────────────
COPY <<'EOF' /usr/local/bin/fsd-entrypoint
#!/usr/bin/env bash
# Entrypoint of the fsd container (runs as root): makes sure the tool links exist in HOME, picks the Tailscale
# network and starts supervisord (tailscaled, syncthing, ai-memory tunnel).
set -euo pipefail
H=/home/fsd

# 1. Right owner on the volumes and links to /opt/fsd (new volume, old volume or new image).
chown 1000:1000 "$H" /media/fsd/Projects 2>/dev/null || true
# The human's home (the vault) is theirs only: the roles and fsd-dispatch are in the fsd group, which would get in with 0750.
chmod 0700 "$H"
# fsd-run runs the PR code: its home is on the /home volume, but keeps nothing from one start to the next.
if [ -d /home/fsd-run ]; then find /home/fsd-run -mindepth 1 -delete; fi
mkdir -p /media/fsd/Projects/projetos && chown 1000:1000 /media/fsd/Projects/projetos
su fsd -c /usr/local/bin/fsd-links
echo "fsd: tools $(cat /opt/fsd/VERSIONS)"

# 2. Tailscale network: tun (needs --cap-add NET_ADMIN --device /dev/net/tun) or userspace (SOCKS5 proxy).
mkdir -p /run/tailscale /var/log/fsd "$H/.local/share/tailscale"
chown 1000:1000 "$H/.local/share/tailscale"
if [ -c /dev/net/tun ] && [ "${TS_USERSPACE:-0}" != 1 ]; then echo tun > /run/fsd-net-mode
else echo userspace > /run/fsd-net-mode; echo "fsd: no /dev/net/tun, Tailscale in userspace (SOCKS5 127.0.0.1:1055)"; fi

# 2b. Native team (E6), only with FSD_NATIVE=1: root runs the team at the pin commit (/srv/fsd/team-pin.json, from fsd-team pin), read
#     from its chamber (/srv/fsd/team.git); it never runs the human's checkout. Without a pin (first boot), it pins GitHub's develop. The
#     fsd-native-setup of that commit creates the users, root's copy of team/, the roles' repository, the profiles, the
#     ai-memory tokens and the broker keys (from the vault). If it fails, the team does not start (fsd-dispatch in FATAL).
rm -f /run/fsd-native
if [ "${FSD_NATIVE:-0}" = 1 ]; then
  AG="$H/.config/fsd-agents"; B=/srv/fsd/team.git; P=/srv/fsd/team-pin.json
  [ -s "$P" ] || fsd-team pin >/dev/null || true   # errors go to stderr; the "fsd: native team at …" line comes below
  sha=$(jq -r '.sha // empty' "$P" 2>/dev/null || true)
  if [[ $sha =~ ^[0-9a-f]{40}$ ]] && git -C "$B" cat-file -e "$sha^{commit}" 2>/dev/null \
     && git -C "$B" show "$sha:team/setup/container/fsd-native-setup" > /run/fsd-native-setup 2>/dev/null \
     && FSD_TEAM_SRC="$B" FSD_TEAM_REF="$sha" FSD_AIM_TOKENS_SRC="$AG/ai-memory-tokens" FSD_CLAUDE_TOKEN_SRC="$AG/claude-oauth-token" FSD_BROKER_KEYS_SRC="$AG/keys" FSD_LOCAL_SRC="$AG/agents.local.json" bash /run/fsd-native-setup; then
    touch /run/fsd-native; echo "fsd: native team at $(git -C "$B" log -1 --format='%h from %ci' "$sha") ($(jq -r .source "$P"))"
  else echo "fsd: FSD_NATIVE=1, but the native team was not prepared (see above; fsd-team status shows the pin)"; fi
fi

# 3. Command given to the container (e.g. docker run ... fsd bash)? It runs instead of supervisord.
[ $# -gt 0 ] && exec "$@"
exec /usr/bin/supervisord -n -c /etc/supervisor/supervisord.conf
EOF

# ── fsd-team: the native team version (the commit root runs) ────────────────────────────────────────
COPY <<'EOF' /usr/local/bin/fsd-team
#!/usr/bin/env bash
# fsd-team pin [--host] | status — the native team version: the team/ commit that root runs. Only root changes it (validation R19):
#   docker exec fsd fsd-team pin
#   pin          fetches GitHub's develop (FSD_REPO_URL) into root's chamber and pins its tip.
#   pin --host   pins the HEAD of the human's clone ($FSD_REPO), to run what is not on develop yet (only what is committed).
#                The same commit as the current pin: nothing changes. Another: writes the pin and asks for the restart; it applies on the next `docker restart fsd`.
#   status       the pin and the commit that is running.
# Chamber: /srv/fsd/team.git, root's bare repo (transfer.fsckObjects checks each incoming object). Pin: /srv/fsd/team-pin.json
# ({"sha", "source": "develop"|"host", "at"}). Running: /srv/fsd/TEAM_SHA, which only fsd-native-setup writes, at boot.
# Exit: 0 ok · 1 failure (network, clone, ref) · 2 usage.
set -euo pipefail
B=${FSD_TEAM_GIT:-/srv/fsd/team.git}; P=${FSD_TEAM_PIN:-/srv/fsd/team-pin.json}; RUNNING=${FSD_TEAM_RUNNING:-/srv/fsd/TEAM_SHA}
die() { echo "fsd-team: $1" >&2; exit "${2:-1}"; }
usage() { sed -n '2,8s/^# \{0,1\}//p' "$0"; }
cmd=${1:-}; shift || true
case "$cmd" in
  pin|status) ;;
  -h|--help|help) usage; exit 0 ;;
  *) usage >&2; exit 2 ;;
esac
host=0
for a in "$@"; do case "$a" in --host) host=1 ;; *) die "unknown option: $a" 2 ;; esac; done
[ "$(id -u)" = 0 ] || die "run as root (docker exec fsd fsd-team $cmd)" 2
pinned=$(jq -r '.sha // empty' "$P" 2>/dev/null || true)
short() { [ -n "$1" ] && git -C "$B" log -1 --format='%h from %ci' "$1" 2>/dev/null || echo "${1:0:7}"; }

if [ "$cmd" = status ]; then
  [ -n "$pinned" ] && echo "pin:     $(short "$pinned") ($(jq -r .source "$P"), pinned at $(jq -r .at "$P"))" || echo "pin:     none (the next boot pins develop)"
  run=$(cat "$RUNNING" 2>/dev/null || true)
  [ -n "$run" ] && echo "running: $(short "$run")" || echo "running: nothing"
  [ -n "$pinned" ] && [ -n "$run" ] && [ "$pinned" != "$run" ] && echo "the pin is not in effect yet: docker restart fsd"
  exit 0
fi

if [ ! -d "$B" ]; then install -d -o root -g root -m 0755 "$(dirname "$B")"; git init -q --bare "$B"; fi
git -C "$B" config transfer.fsckObjects true
if [ "$host" = 1 ]; then
  src=host; repo=${FSD_REPO:?set FSD_REPO (the clone of the human)}
  for d in "$repo" "$repo/.git"; do git config --system --get-all safe.directory 2>/dev/null | grep -qxF "$d" || git config --system --add safe.directory "$d"; done
  git -C "$B" fetch -q --no-tags "$repo" "+HEAD:refs/fsd/host" || die "could not read the HEAD of $repo"
  ref=refs/fsd/host
else
  src=develop; url=${FSD_REPO_URL:?set FSD_REPO_URL (the fsd repository)}
  git -C "$B" fetch -q --no-tags "$url" "+refs/heads/develop:refs/fsd/develop" || die "could not fetch develop from $url"
  ref=refs/fsd/develop
fi
sha=$(git -C "$B" rev-parse --verify --quiet "$ref^{commit}") || die "$ref does not point to a commit"
git -C "$B" cat-file -e "$sha:team/setup/container/fsd-native-setup" 2>/dev/null || die "$(short "$sha") does not have the native team's team/"
if [ "$sha" = "$pinned" ]; then echo "fsd-team: the team is already pinned at $(short "$sha") ($src); nothing changes"; exit 0; fi
git -C "$B" update-ref refs/fsd/pinned "$sha"   # the pinned commit does not go away in a gc
tmp=$(mktemp "$P.XXXXXX")
jq -n --arg sha "$sha" --arg source "$src" --arg at "$(date -u +%Y-%m-%dT%H:%M:%SZ)" '{sha: $sha, source: $source, at: $at}' > "$tmp"
chmod 0644 "$tmp"; mv -f "$tmp" "$P"
echo "fsd-team: team pinned at $(short "$sha") ($src)${pinned:+, before at ${pinned:0:7}}"
[ "$(cat "$RUNNING" 2>/dev/null || true)" = "$sha" ] && echo "this commit is already running" || echo "applies on the next restart: docker restart fsd"
EOF

# ── fsd-svc: the 3 services, called by supervisord ──────────────────────────────────────────────────
COPY <<'EOF' /usr/local/bin/fsd-svc
#!/usr/bin/env bash
# fsd-svc tailscaled|syncthing|tunnel|broker|dispatch — services of the fsd container, called by supervisord.
set -uo pipefail
H=/home/fsd; MODE="$(cat /run/fsd-net-mode 2>/dev/null || echo tun)"
STATE=(--state="$H/.local/share/tailscale/tailscaled.state" --socket=/run/tailscale/tailscaled.sock)
case "${1:-}" in
  tailscaled)
    if [ "$MODE" = tun ]; then exec /usr/sbin/tailscaled "${STATE[@]}"
    else exec /usr/sbin/tailscaled --tun=userspace-networking --socks5-server=127.0.0.1:1055 "${STATE[@]}"; fi ;;
  syncthing)
    [ "$MODE" = userspace ] && export all_proxy=socks5://127.0.0.1:1055 ALL_PROXY=socks5://127.0.0.1:1055
    exec /usr/bin/syncthing serve --no-browser --no-restart ;;
  tunnel)
    # Tunnel 127.0.0.1:49374 -> the hub's ai-memory. Waits for the key (~/.ssh/id_matriz) and Tailscale; retries every 5 s.
    # ConnectTimeout: the 1st attempt goes out before Tailscale is up, by the wrong route; without it, it got stuck for more than 2 min.
    M="${FSD_HUB:?defina FSD_HUB (team.env)}"; P=()
    [ "$MODE" = userspace ] && P=(-o "ProxyCommand=nc -X 5 -x 127.0.0.1:1055 %h %p")
    while true; do
      if [ -f "$H/.ssh/id_matriz" ]; then
        ssh -NT -i "$H/.ssh/id_matriz" "${P[@]}" -o BatchMode=yes -o StrictHostKeyChecking=accept-new \
            -o ConnectTimeout=10 -o ExitOnForwardFailure=yes -o ServerAliveInterval=15 -o ServerAliveCountMax=2 \
            -L 127.0.0.1:49374:127.0.0.1:49374 "${FSD_HUB_USER:?defina FSD_HUB_USER (team.env)}@$M"
      fi
      sleep 5
    done ;;
  broker|dispatch)
    # Native team (E6): the token broker (fsd-broker) and the session supervisor (fsd-dispatch, from the pinned copy). Without FSD_NATIVE=1
    # (without /run/fsd-native, which the entrypoint creates after fsd-native-setup), the program stays idle and nothing changes.
    # Validation R49: native team requested (FSD_NATIVE=1) and not prepared → error (supervisorctl shows FATAL); not requested → sleeps.
    if [ ! -e /run/fsd-native ]; then [ "${FSD_NATIVE:-0}" = 1 ] && { echo "fsd-svc: FSD_NATIVE=1, but the native team was not prepared (see the entrypoint log: docker logs fsd)"; exit 1; }; exec sleep infinity; fi
    T=/srv/fsd/team
    if [ "$1" = broker ]; then exec runuser -u fsd-broker -- env HOME=/home/fsd-broker node "$T/bin/fsd-broker" loop; fi
    out=$(runuser -u fsd-dispatch -- env HOME=/home/fsd-dispatch FSD_REPO=/srv/fsd/repo FSD_PIN_SHA="$(cat /srv/fsd/TEAM_SHA)" node "$T/bin/fsd-dispatch" pin) || exit 1
    pinned=$(sed -n 's/^run: \(.*\) loop$/\1/p' <<<"$out")
    # Validation R1/R12: the supervisor reads and writes the state of each role in /var/lib/fsd-state/<role>, and the team PAUSE is in the root.
    exec runuser -u fsd-dispatch -- env HOME=/home/fsd-dispatch FSD_REPO=/srv/fsd/repo FSD_RUNNER=session FSD_SESSION_VIA=sudo FSD_STATE_ROOT=/var/lib/fsd-state node "$pinned" loop ;;
  *) echo "usage: fsd-svc tailscaled|syncthing|tunnel|broker|dispatch"; exit 2 ;;
esac
EOF

# ── fsd-links: links HOME (volume) to the image tools, at the hub's paths ──────────────────
COPY <<'EOF' /usr/local/bin/fsd-links
#!/usr/bin/env bash
# fsd-links — (re)creates in HOME the links to the tools in /opt/fsd, at the same paths as the hub.
# Idempotent; runs at build and at each container start (old volumes or new image).
set -euo pipefail
H=/home/fsd; O=/opt/fsd; CV="$(cat $O/CLAUDE_VERSION)"
mkdir -p "$H/.local/bin" "$H/.local/share" "$H/.local/lib"
link() { # link <target> <link>: replaces an old real folder (previous layout) with a link
  if [ -e "$2" ] && [ ! -L "$2" ]; then rm -rf "$2"; fi
  ln -sfn "$1" "$2"
}
link "$O/nvm"        "$H/.nvm"
link "$O/claude"     "$H/.local/share/claude"
link "$O/ai-memory"  "$H/.local/lib/ai-memory"
link "$O/ai-memory/ai-memory"        "$H/.local/bin/ai-memory"
link "$O/claude/versions/$CV"        "$H/.local/bin/claude"
for b in rtk age age-keygen; do link "$O/bin/$b" "$H/.local/bin/$b"; done
# HOME without .bashrc or .profile (volume created empty): copies the Ubuntu defaults.
for f in .bashrc .profile .bash_logout; do [ -e "$H/$f" ] || cp "/etc/skel/$f" "$H/$f"; done
# .bashrc the same as the hub's (nvm + PATH)
grep -q '# fsd (igual à matriz)' "$H/.bashrc" 2>/dev/null || cat >> "$H/.bashrc" <<'RC'

# fsd (igual à matriz)
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
export PATH="$HOME/.local/bin:$PATH"
RC
# Reminder on entry, until fsd-setup finishes.
grep -q '# fsd (lembrete do setup)' "$H/.bashrc" 2>/dev/null || cat >> "$H/.bashrc" <<'RC'

# fsd (lembrete do setup)
[ -f "$HOME/.local/state/fsd-setup.ok" ] || printf '\n\033[1;35m🍩 New machine! Type \033[1;33mfsd-setup\033[1;35m and press Enter.\033[0m\n\n'
RC
EOF

# ── entrar: opens the terminal as the user, in the project folder ───────────────────────────────────────
COPY <<'EOF' /usr/local/bin/entrar
#!/usr/bin/env bash
# entrar [command…] — called by `docker exec -it fsd entrar`. Becomes the fsd user, goes into the
# project folder (or HOME, if there is no clone yet) and opens bash. With arguments, runs the command.
set -euo pipefail
H=/home/fsd; REPO=/media/fsd/Projects/projetos/fred-ships-donuts
if [ "$(id -u)" = 0 ]; then
  cd "$REPO" 2>/dev/null || cd "$H"
  exec runuser -u fsd -- env HOME="$H" USER=fsd LOGNAME=fsd SHELL=/bin/bash "$0" "$@"
fi
[ $# -gt 0 ] && exec bash -lc "$*"
exec bash -l
EOF

# ── fsd-setup: the wizard that configures the new machine ──────────────────────────────────────────────
COPY <<'EOF' /usr/local/bin/fsd-setup
#!/usr/bin/env bash
# fsd-setup — configures the new fsd machine, from scratch to ready.
# Run it as many times as you like: what is already done is skipped. It only stops when it needs you:
# the logins (Tailscale, GitHub, Claude), the secrets password and the line to paste on the hub.
set -uo pipefail
H=/home/fsd
REPO=/media/fsd/Projects/projetos/fred-ships-donuts
AG="$H/.config/fsd-agents"; TEAM="$REPO/team"
[ -f "${FSD_TEAM_ENV:-$H/.config/fsd-agents/team.env}" ] && . "${FSD_TEAM_ENV:-$H/.config/fsd-agents/team.env}"
M="${FSD_HUB:?set FSD_HUB in team.env (docker run --env-file team.env)}"; MSID="${FSD_HUB_SYNC_ID:?set FSD_HUB_SYNC_ID in team.env}"
: "${FSD_AGENTS_URL:?set FSD_AGENTS_URL (private vault) in team.env}"; FSD_AGENTS_BRANCH="${FSD_AGENTS_BRANCH:-main}"
MODE="$(cat /run/fsd-net-mode 2>/dev/null || echo tun)"
NOME="$(hostname)"

passo()  { printf '\n\033[1;35m🍩 %s\033[0m\n' "$*"; }
ok()     { printf '   \033[32m✓ %s\033[0m\n' "$*"; }
voce()   { printf '   \033[1;33m👉 %s\033[0m\n' "$*"; }
falha()  { printf '   \033[31m✗ %s\033[0m\n' "$*"; printf '   Fix it and run \033[1mfsd-setup\033[0m again: it continues from here.\n'; exit 1; }
alcanca() { # alcanca <ip> <port>: opens a TCP connection through the tailnet (tun or SOCKS5)
  if [ "$MODE" = userspace ]; then nc -z -w 5 -X 5 -x 127.0.0.1:1055 "$1" "$2" 2>/dev/null
  else nc -z -w 5 "$1" "$2" 2>/dev/null; fi
}
tunel_ok() { curl -sf -m 3 http://127.0.0.1:49374/healthz >/dev/null; }
stcfg() { local c="$H/.local/state/syncthing/config.xml"; [ -f "$c" ] || c="$H/.config/syncthing/config.xml"; echo "$c"; }

[ "$(id -u)" = 1000 ] || { echo "Run as fsd. Enter with: docker exec -it fsd entrar"; exit 2; }
case "$NOME" in fsd-*) ;; *) echo "warning: this machine is named '$NOME'. It normally starts with fsd- (docker run --hostname fsd-…).";; esac

passo "1/9  Tailscale: the secret path to the hub"
if tailscale status >/dev/null 2>&1; then ok "conectada como $NOME ($(tailscale ip -4 | head -1))"
else
  [ -n "${TS_AUTHKEY:-}" ] || voce "A link will show up. Open it in the browser, sign in to your account and approve this machine."
  sudo tailscale up --hostname "$NOME" ${TS_AUTHKEY:+--authkey="$TS_AUTHKEY"} || falha "Tailscale did not connect"
  ok "conectada ($(tailscale ip -4 | head -1))"
fi
for _ in $(seq 1 15); do alcanca "$M" 22 && break; sleep 2; done
alcanca "$M" 22 && ok "the hub ($M) answers" || falha "cannot reach the hub at $M. Is it on and in Tailscale?"

passo "2/9  GitHub (the login is yours)"
if gh auth status >/dev/null 2>&1; then ok "logado como $(gh api user -q .login)"
else
  voce "An 8-letter code and a link will show up. Open the link, paste the code and authorize."
  gh auth login -h github.com -p https -w -s repo,workflow,project,admin:org,gist,user:email || falha "the GitHub login did not finish"
fi
gh auth setup-git || falha "gh auth setup-git failed"
[ -n "$(git config --global user.name)" ] || git config --global user.name "${FSD_GIT_NAME:-$(gh api user -q '.name // .login')}"
if [ -z "$(git config --global user.email)" ]; then
  e="${FSD_GIT_EMAIL:-$(gh api user/emails -q '[.[] | select(.primary)][0].email' 2>/dev/null)}"
  [ -n "$e" ] || e="$(gh api user -q '"\(.id)+\(.login)@users.noreply.github.com"')"
  git config --global user.email "$e"
fi
git config --global core.autocrlf false
ok "git: $(git config --global user.name) <$(git config --global user.email)>"

passo "3/9  Code"
[ -d "$REPO/.git" ] || git clone "$FSD_REPO_URL" "$REPO" || falha "could not clone fsd"
ok "fsd em $REPO"
[ -d "$AG/.git" ] || git clone -b "$FSD_AGENTS_BRANCH" "$FSD_AGENTS_URL" "$AG" || falha "could not clone the vault (fsd-agents)"
ok "vault (secrets and state) at $AG; team code at $TEAM"

passo "4/9  Secrets (the password is yours)"
if [ -s "$H/.local/share/ai-memory/config.toml" ] && compgen -G "$AG/keys/*.pem" >/dev/null; then ok "already here"
else
  voce "Type the secrets.tar.age password. The letters do not show while you type, and that is normal."
  "$TEAM/bin/fsd-secrets" unpack || falha "the password did not open the secrets"
fi
mkdir -p "$H/.local/bin"
for b in fsd-agent fsd-stats fsd-watch fsd-cleanup; do rm -f "$H/.local/bin/$b"; done   # on the author's machine now (fsd-host)
for b in fsd-sync-pair fsd-map; do ln -sfn "$TEAM/bin/$b" "$H/.local/bin/$b"; done
ok "shortcuts: fsd-sync-pair, fsd-map"

passo "5/9  The hub accepts this machine (ai-memory tunnel and Syncthing)"
mkdir -p "$H/.ssh" && chmod 700 "$H/.ssh"
[ -f "$H/.ssh/id_matriz" ] || ssh-keygen -q -t ed25519 -N '' -C "$NOME" -f "$H/.ssh/id_matriz"
for _ in $(seq 1 30); do "$TEAM/bin/fsd-sync-pair" id >/dev/null 2>&1 && break; sleep 2; done
SID="$("$TEAM/bin/fsd-sync-pair" id 2>/dev/null)" || falha "the local Syncthing does not answer (see /var/log/fsd/syncthing.log)"
MYIP="$(tailscale ip -4 | head -1)"
if tunel_ok; then ok "ai-memory tunnel up"
else
  voce "On the HUB, open a terminal, paste this whole line and press Enter:"
  printf '\n\033[1mfsd-accept %s %s %s '\''%s'\''\033[0m\n\n' "$NOME" "$MYIP" "$SID" "$(cat "$H/.ssh/id_matriz.pub")"
  voce "I wait here. A few seconds after you paste it, the tunnel comes up by itself."
  until tunel_ok; do sleep 5; printf '.'; done; echo
  ok "ai-memory tunnel up"
fi

passo "6/9  Syncthing: copy the hub's settings"
if grep -q "$MSID" "$(stcfg)"; then ok "already paired with the hub"
else "$TEAM/bin/fsd-sync-pair" add "$MSID" "$M" matriz --first || falha "the Syncthing pairing failed"; fi
voce "Waiting for all the folders to arrive. The first time, it can take a few minutes."
st=""
for i in $(seq 1 360); do
  st="$("$TEAM/bin/fsd-sync-pair" status 2>/dev/null)"
  [ -n "$st" ] && ! grep -qv 'idle, to receive 0,' <<<"$st" && break
  [ $((i % 6)) = 1 ] && { sed 's/^/     /' <<<"$st"; echo; }
  sleep 5
done
[ -n "$st" ] && ! grep -qv 'idle, to receive 0,' <<<"$st" || falha "the folders did not finish arriving in 30 min. Run fsd-sync-pair status to see"
ok "folders up to date"

passo "7/9  Claude (the login is yours)"
claude mcp get ai-memory >/dev/null 2>&1 || claude mcp add -s user ai-memory -- "$H/.local/lib/ai-memory/ai-memory" mcp-bridge --server-url http://127.0.0.1:49374/mcp >/dev/null
ok "ai-memory MCP registered"
if [ -s "$H/.claude/.credentials.json" ]; then ok "already logged in"
else
  voce "Claude will open. Answer what it asks, type /login and follow the link. At the end, type /exit."
  read -rp "   Press Enter to open Claude… " _
  (cd "$REPO" && claude) || true
  [ -s "$H/.claude/.credentials.json" ] && ok "logged in" || falha "the Claude login did not finish"
fi
CONTA="$(node "$TEAM/setup/check-claude-account")" && ok "$CONTA" || falha "$CONTA"   # #218: the agents' account (FSD_CLAUDE_ACCOUNT)
[ "$(grep -c aim_ "$H/.claude/settings.json" 2>/dev/null)" = 0 ] || [ ! -f "$H/.claude/settings.json" ] \
  || echo "   warning: ~/.claude/settings.json has an aim_ token (it should not)"

passo "8/9  Project: install and build"
cd "$REPO" || falha "$REPO is missing"
[ -d node_modules ] || npm ci || falha "npm ci failed"
npm run build >/dev/null || falha "npm run build failed (run npm run build to see the error)"
team/bin/fsd-map build >/dev/null || falha "fsd-map build failed (run team/bin/fsd-map status)"
ok "installed and built"

passo "9/9  Final check"
if pgrep -x tailscaled >/dev/null && pgrep -x syncthing >/dev/null && pgrep -f '49374:127.0.0.1:49374' >/dev/null
then ok "3 services running"; else echo "   warning: a service stopped (docker exec -u root fsd supervisorctl status)"; fi
CONTA="$(node "$TEAM/setup/check-claude-account")" && ok "Claude: $CONTA" || falha "$CONTA"
tunel_ok && ok "ai-memory answers through the tunnel" || echo "   warning: the tunnel is down"
ai-memory status >/dev/null 2>&1 && ok "ai-memory status ok" || echo "   warning: ai-memory status failed (run ai-memory doctor)"
mkdir -p "$H/.local/state" && date -Is > "$H/.local/state/fsd-setup.ok"

printf '\n\033[1;32m🎉 Done! The machine %s is configured.\033[0m\n' "$NOME"
cat <<'FIM'
   The Syncthing folders are in "receive only": the hub rules and nothing from here goes back to it.
   When this becomes the work machine (and the hub is stopped), run:  fsd-sync-pair promote
   To use it: claude  ·  git and npm as usual. The team is watched and driven from your machine: fsd-watch, fsd-stats, fsd-agent <role> claude
FIM
EOF

COPY <<'EOF' /etc/supervisor/conf.d/fsd.conf
; Services of the fsd container (instead of systemd). Logs in /var/log/fsd/. State: supervisorctl status
[program:tailscaled]
command=/usr/local/bin/fsd-svc tailscaled
priority=10
autorestart=true
stdout_logfile=/var/log/fsd/tailscaled.log
redirect_stderr=true

[program:syncthing]
command=/usr/local/bin/fsd-svc syncthing
user=fsd
environment=HOME="/home/fsd",USER="fsd",STNORESTART="1"
priority=20
autorestart=true
stdout_logfile=/var/log/fsd/syncthing.log
redirect_stderr=true

[program:fsd-tunnel]
command=/usr/local/bin/fsd-svc tunnel
user=fsd
environment=HOME="/home/fsd",USER="fsd"
priority=30
autorestart=true
stdout_logfile=/var/log/fsd/tunnel.log
redirect_stderr=true

; Native team (E6): only acts with FSD_NATIVE=1 (otherwise the program sleeps). Root here; fsd-svc switches to fsd-broker / fsd-dispatch.
[program:fsd-broker]
command=/usr/local/bin/fsd-svc broker
priority=60
autorestart=true
stdout_logfile=/var/log/fsd/broker.log
redirect_stderr=true

[program:fsd-dispatch]
command=/usr/local/bin/fsd-svc dispatch
priority=70
autorestart=true
startretries=10
stdout_logfile=/var/log/fsd/dispatch.log
redirect_stderr=true
EOF

# A file edited on Windows (CRLF) breaks the scripts: strips the \r and makes sure of the execute permission.
RUN cd /usr/local/bin && sed -i 's/\r$//' fsd-entrypoint fsd-svc fsd-links entrar fsd-setup fsd-team /etc/supervisor/conf.d/fsd.conf \
 && chmod 755 fsd-entrypoint fsd-svc fsd-links entrar fsd-setup fsd-team \
 && su fsd -c /usr/local/bin/fsd-links

# VS Code (Dev Containers extension → "Attach to Running Container"): enters as the user, not as root
# (otherwise the files created are owned by root), and opens straight in the project folder.
LABEL devcontainer.metadata='[{"remoteUser":"fsd","workspaceFolder":"/media/fsd/Projects/projetos/fred-ships-donuts"}]'

# Validation R13: the native team also lives on volumes (the role homes with login, trust, transcripts and clones; the supervisor; the
# team copy and the repository; the state). Use named volumes in docker run (team/README.md, "Native team"), otherwise a docker rm loses everything.
# Four volumes: the homes are together in /home (what separates the roles is the uid and the 0700 of each home, not the volume).
VOLUME ["/home", "/media/fsd/Projects", "/srv/fsd", "/var/lib/fsd-state"]
ENTRYPOINT ["/usr/local/bin/fsd-entrypoint"]
