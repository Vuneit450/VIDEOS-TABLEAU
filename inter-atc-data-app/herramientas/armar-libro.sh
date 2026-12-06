#!/usr/bin/env bash
# Arma el libro INTER ATC (.twbx) con la data app y el piso de portafolio.
# Uso: armar-libro.sh <ruta portafolio> <salida.twbx>
set -euo pipefail
H="$(cd "$(dirname "$0")" && pwd)"
PORT="${1:?ruta a portafolio}"; OUT="${2:?salida .twbx}"
TABLEROS=0 DATAAPP="$H/../pkg" python3 -W ignore "$H/empaquetar2.py" "$H/base.twbx" "$PORT/piso-3d" "$OUT"
# Permitido: el enlace público del QR para teléfono (URL_PUBLICA_*). Cualquier otra referencia a github.io carga contenido bloqueado en la oficina.
n=$(unzip -p "$OUT" '*' 2>/dev/null | grep -a 'github\.io' | grep -v 'URL_PUBLICA_' | grep -vE '^\s*(//|/\*|\*)|github\.io\), NO location' | grep -c . || true)
[ "$n" = 0 ] || { echo "ERROR: quedan $n referencias a github.io"; exit 1; }
echo "OK $OUT"
