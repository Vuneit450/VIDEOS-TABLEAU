#!/usr/bin/env python3
"""Copia los videos a Cloudflare R2 y hace que la galería los tome de ahí (GitHub queda de respaldo).

En seco (no sube ni cambia nada):
    python3 herramientas/videos_a_r2.py --bucket NOMBRE --base https://videos.ejemplo.com

De verdad (requiere sesión de wrangler; ver docs/plan-videos-r2.md):
    python3 herramientas/videos_a_r2.py --bucket NOMBRE --base https://videos.ejemplo.com --subir

No borra nada, no toca el historial ni mueve los videos.
"""
import argparse
import hashlib
import http.client
import json
import os
import re
import shlex
import subprocess
import sys
import urllib.request
from pathlib import Path

ENCABEZADO = ('// De dónde se sirven los videos. Vacío = desde este repositorio (como siempre).\n'
              '// Lo llena herramientas/videos_a_r2.py; para volver atrás, dejar {}. Ver docs/plan-videos-r2.md.\n')


def publicado(url, bytes_):
    """True si la dirección pública responde con el mismo tamaño."""
    pedido = urllib.request.Request(url, method='HEAD', headers={'User-Agent': 'videos-a-r2'})
    try:
        with urllib.request.urlopen(pedido, timeout=60) as r:
            return int(r.headers.get('Content-Length', -1)) == bytes_
    except (OSError, http.client.HTTPException, ValueError) as e:
        print(f'  no responde: {e}')
        return False


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument('--bucket', required=True, help='bucket de R2 (público solo para leer)')
    p.add_argument('--base', required=True, help='dirección pública del bucket, con https://')
    p.add_argument('--subir', action='store_true', help='sube de verdad; sin esto solo muestra lo que haría')
    p.add_argument('--repo', default=Path(__file__).resolve().parent.parent, type=Path)
    a = p.parse_args()
    # Los dos terminan en una orden y en una dirección pública: solo se acepta su forma exacta.
    if not re.fullmatch(r'https://[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:\d+)?(/[A-Za-z0-9._~-]+)*/?', a.base):
        sys.exit('--base debe ser una dirección https:// sin espacios, parámetros ni símbolos, como https://videos.ejemplo.com')
    if not re.fullmatch(r'[a-z0-9][a-z0-9-]{1,61}[a-z0-9]', a.bucket):
        sys.exit('--bucket debe tener de 3 a 63 minúsculas, números o guiones.')
    base = a.base.rstrip('/')
    videos = sorted((a.repo / 'MANUALES-DE-USO').glob('*.mp4'))
    if not videos:
        sys.exit('No hay videos en MANUALES-DE-USO.')

    fuente = {}
    wrangler = shlex.split(os.environ.get('WRANGLER', 'npx wrangler'))
    for v in videos:
        datos = v.read_bytes()
        if datos.startswith(b'version https://git-lfs'):
            sys.exit(f'{v.name} es un puntero, no el video. Baja el archivo completo.')
        if datos[4:8] != b'ftyp':
            sys.exit(f'{v.name} no es un MP4 (está vacío, incompleto o es otro tipo de archivo).')
        # La huella en la ruta hace que un video reemplazado tenga dirección nueva (sin copias viejas en caché).
        clave = f'videos/{hashlib.sha256(datos).hexdigest()[:12]}/{v.name}'
        url = f'{base}/{clave}'
        orden = wrangler + ['r2', 'object', 'put', f'{a.bucket}/{clave}', '--file', str(v), '--content-type', 'video/mp4', '--remote']
        print(f'{v.name}  {len(datos) / 1048576:.1f} MB  ->  {url}')
        if a.subir:
            subprocess.run(orden, check=True)
            if not publicado(url, len(datos)):
                sys.exit('La dirección pública no coincide. No se cambió la fuente: la galería sigue usando GitHub.')
        else:
            print('  ' + shlex.join(orden))
        fuente[f'MANUALES-DE-USO/{v.name}'] = {'url': url, 'bytes': len(datos)}

    if not a.subir:
        print(f'\nEn seco: {len(fuente)} videos. No se subió ni se cambió nada. Agrega --subir para hacerlo.')
        return
    destino = a.repo / 'sitio' / 'fuente.js'
    destino.write_text(ENCABEZADO + 'const FUENTE_VIDEOS = ' + json.dumps(fuente, indent=1) + ';\n', encoding='utf-8')
    print(f'\nListo: {len(fuente)} videos en R2. Falta revisar y publicar {destino.relative_to(a.repo)}.')


if __name__ == '__main__':
    main()
