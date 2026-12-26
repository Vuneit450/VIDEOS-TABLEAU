# Videos de tableros

Galería de manuales en video: https://vuneit450.github.io/VIDEOS-TABLEAU/

| Qué | Dónde |
|---|---|
| Lista de videos (una línea por video) | `index.html`, en `MANUALES` |
| Diseño y comportamiento de la página | `sitio/` |
| Capítulos, subtítulos, preguntas y examen | `datos/` (editar y correr `python3 datos/generar.py`) |
| Enlaces «¿Cómo se lee esto?» para Tableau | `docs/enlaces-tableau.md` |
| Plan para sacar los videos de GitHub (sin aplicar) | `docs/plan-videos-r2.md` y `herramientas/` |
| Videos | `MANUALES-DE-USO/` |
| Portadas (PNG de 1600 × 560) | `portadas/` |
| Subir o reemplazar videos desde Windows | `subir-videos.ps1` |
| Revisar todo antes de publicar | `node pruebas/probar.mjs` |
| Atacar la galería y los scripts con entradas hostiles | `node pruebas/estres.mjs` |
| Última revisión y pendientes | `docs/estres-2026-12-26.md` (anterior: `docs/revision-2026-12-23.md`) |

## Reglas
- **No renombrar ni mover** videos, portadas ni `subir-videos.ps1`: hay tableros y mensajes que ya usan esos enlaces. Para actualizar un video, se reemplaza con el mismo nombre.
- Cada video pesa menos de 100 MB. Su nombre es `MANUAL-<CLIENTE>.mp4` o `BINATSA-<TEMA>.mp4`: mayúsculas sin acento, números y guiones.
- Un video que empieza con `BINATSA` sale en la sección de BINATSA; los demás, en la de manuales.
- Enlace directo a un video: `?v=` y su `id`, por ejemplo `?v=tiktok`.
- Enlace a un tramo: `?v=tiktok&t=90&fin=120` (segundos).
- Si reemplazas un video, sus capítulos y preguntas se esconden hasta volver a medir sus tiempos.
- El repositorio es público: aquí no va nada privado.
