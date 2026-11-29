#!/bin/bash
# iPTV 本地服务管理：./iptv.sh {start|stop|restart|status}
set -euo pipefail

DIR="$(cd "$(dirname "$0")" && pwd)"
LABEL="com.local.iptv"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
PORT=1905
URL="http://127.0.0.1:$PORT"

loaded() { launchctl print "gui/$(id -u)/$LABEL" >/dev/null 2>&1; }

start() {
  if loaded; then
    launchctl kickstart -k "gui/$(id -u)/$LABEL"
  else
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
  fi
  echo "iPTV 已启动，管理后台 $URL/admin"
}

stop() {
  if loaded; then
    launchctl bootout "gui/$(id -u)" "$PLIST"
    echo "iPTV 已停止"
  else
    echo "iPTV 没有在运行"
  fi
}

status() {
  if loaded; then
    echo "launchd: 已加载 ($LABEL)"
  else
    echo "launchd: 未加载"
  fi
  echo "端口 $PORT:"
  lsof -nP -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null || echo "  没有进程监听"
  echo "接口:"
  curl -s -o /dev/null -w "  管理后台 %{http_code}\n" -m 10 "$URL/admin" || true
  curl -s -o /dev/null -w "  M3U 播放列表 %{http_code}\n" -m 10 "$URL/interface.m3u" || true
  echo "最近日志:"
  tail -n 5 "$DIR/logs/service.log" 2>/dev/null
}

case "${1:-status}" in
  start) start ;;
  stop) stop ;;
  restart) stop; sleep 1; start ;;
  status) status ;;
  *)
    echo "用法: $0 {start|stop|restart|status}" >&2
    exit 2
    ;;
esac
