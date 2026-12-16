#!/bin/sh
# Run the listener at login on macOS and restart it whenever it exits.
set -eu

repo=$(cd "$(dirname "$0")/.." && pwd)
label=local.meeting-notes
plist="$HOME/Library/LaunchAgents/$label.plist"
domain="gui/$(id -u)"

install() {
  bun=$(command -v bun)
  hex=$(command -v hex)
  lark=$(command -v lark-cli)
  node=$(command -v node)
  opencode=$(command -v opencode)
  path="$(dirname "$bun"):$(dirname "$hex"):$(cd "$(dirname "$lark")" && pwd -P):$(cd "$(dirname "$node")" && pwd -P):$(dirname "$opencode"):/usr/bin:/bin"

  mkdir -p "$(dirname "$plist")" "$HOME/Library/Logs"
  cat >"$plist" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$label</string>
  <key>ProgramArguments</key>
  <array><string>$bun</string><string>$repo/src/main.ts</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$path</string></dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/meeting-notes.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/meeting-notes.log</string>
</dict>
</plist>
EOF

  launchctl bootout "$domain/$label" 2>/dev/null || true
  launchctl bootstrap "$domain" "$plist"
}

uninstall() {
  launchctl bootout "$domain/$label" 2>/dev/null || true
  rm -f "$plist"
}

case "${1:-}" in
  install) install ;;
  uninstall) uninstall ;;
  restart) launchctl kickstart -k "$domain/$label" ;;
  *) echo "usage: $0 install | uninstall | restart" >&2 && exit 2 ;;
esac
