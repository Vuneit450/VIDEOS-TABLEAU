#!/usr/bin/env bash
# Arma el libro INTER ATC (.twbx) con la data app y el piso de portafolio.
# Uso: armar-libro.sh <ruta portafolio> <salida.twbx>
set -euo pipefail
H="$(cd "$(dirname "$0")" && pwd)"
PORT="${1:?ruta a portafolio}"; OUT="${2:?salida .twbx}"
TABLEROS=0 DATAAPP="$H/../pkg" python3 -W ignore "$H/empaquetar2.py" "$H/base.twbx" "$PORT/piso-3d" "$OUT"
n=$(unzip -p "$OUT" '*' 2>/dev/null | grep -c 'github\.io' || true)
[ "$n" = 0 ] || { echo "ERROR: quedan $n referencias a github.io"; exit 1; }
echo "OK $OUT"
