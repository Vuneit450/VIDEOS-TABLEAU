# Plan: sacar los videos de GitHub

Estado: preparado y probado en seco. **No se ha subido nada** y la galería sigue usando GitHub.

## Para qué
Los 7 videos pesan unos 515 MB y cada versión vieja se queda en el historial. Pages admite hasta 1 GB por sitio.

## Lo que hace falta (una sola vez, el dueño de la cuenta de Cloudflare)
1. Crear un bucket de R2 **solo para estos videos** (todo lo que se ponga ahí será público). No usar el de datos.
2. Darle acceso público de lectura, de preferencia con un dominio propio.
3. Revisar precios y límites vigentes de R2.
4. Iniciar sesión en la PC: `npx wrangler login`. No se guarda ninguna llave en el repo.

## Pasos
| # | Paso | Cómo se deshace |
|---|---|---|
| 1 | En seco: `python3 herramientas/videos_a_r2.py --bucket NOMBRE --base https://DIRECCION` | No cambia nada |
| 2 | Lo mismo con `--subir`: copia, comprueba cada dirección y escribe `sitio/fuente.js` | `fuente.js` vuelve a `{}` |
| 3 | `node pruebas/probar.mjs`, publicar y probar en PC y celular | Revertir el commit |
| 4 | Semanas después, si todo va bien, decidir si se borran los MP4 del repo | Ver abajo |

## Cómo queda la galería
- Toma cada video de R2; si R2 falla, sigue con la copia de GitHub desde el mismo segundo.
- Si alguien reemplaza un video con `subir-videos.ps1` (se usa igual), el tamaño ya no coincide y la galería
  usa el de GitHub hasta volver a correr el paso 2.
- Los enlaces `?v=` no cambian.

## El paso 4 no está hecho ni decidido
Antes de borrar del repo hay que:
- cambiar `subir-videos.ps1` y `publicar_video.py` para que suban a R2;
- revisar que ningún tablero enlace directo a un `.mp4` de GitHub Pages (esos enlaces se romperían);
- ajustar `pruebas/probar.mjs`, que hoy exige los archivos.

Borrarlos no reduce el historial. Reescribirlo no se recomienda.
