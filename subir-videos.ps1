# subir-videos.ps1 — (en la computadora del usuario) sube los manuales en video a Vuneit450/videos-tableau (siempre desde Descargas)
# ÚNICO CAMBIO: la lista $Videos. Una línea por video:
#   "NOMBRE.mp4"                          -> se llama igual en Descargas y en GitHub
#   "NOMBRE-EN-GITHUB.mp4 <= ARCHIVO.mp4"  -> en GitHub con el nombre de la izquierda; en Descargas, el de la derecha
# Correr:  powershell -ExecutionPolicy Bypass -File "$env:USERPROFILE\Downloads\subir-videos.ps1"
# En una sesión de Claude, el equivalente es publicar_video.py (sube solo, sin preguntar).
# El nombre en GitHub empieza con MANUAL- o BINATSA; se publica en mayúsculas y con guiones (manual-x_y.MP4 -> MANUAL-X-Y.mp4).
# Si el nombre ya existe en GitHub, se reemplaza (los links no cambian). Si no existe, se agrega como video nuevo.
# Los videos también se pueden pasar al correrlo, sin editar el archivo:
#   powershell -ExecutionPolicy Bypass -File subir-videos.ps1 "MANUAL-X.mp4 <= ARCHIVO.mp4" "MANUAL-Y.mp4"
# Se queda en la raíz con este nombre: la línea de abajo lo baja de ahí. Hay una copia en la skill videos-manuales; si se cambia aquí, copiarlo allá.
# Para bajarlo y correrlo en un solo paso (está publicado en el repo VIDEOS-TABLEAU):
#   irm https://raw.githubusercontent.com/Vuneit450/VIDEOS-TABLEAU/main/subir-videos.ps1 -OutFile "$env:TEMP\subir-videos.ps1"; powershell -ExecutionPolicy Bypass -File "$env:TEMP\subir-videos.ps1" "MANUAL-X.mp4 <= ARCHIVO.mp4"
$Videos = @(
  "MANUAL-CLIENTE.mp4 <= MANUAL-COBRANZA-CLIENTE.mp4"
  "MANUAL-OTRO-CLIENTE.mp4"
)
if ($args.Count -gt 0) { $Videos = @($args) }   # los que se pasen al correrlo mandan sobre la lista de arriba

& {
$ErrorActionPreference = "Stop"
$Repo      = "https://Vuneit450@github.com/Vuneit450/VIDEOS-TABLEAU.git"   # entra con la cuenta Vuneit450
$Autor     = "Jonathan Frias"
$Correo    = "Vuneit450@users.noreply.github.com"                          # correo privado de GitHub de Vuneit450
$Carpeta   = Join-Path $env:TEMP "videos-tableau"
$Descargas = Join-Path $env:USERPROFILE "Downloads"
$Paginas   = "https://vuneit450.github.io/VIDEOS-TABLEAU/MANUALES-DE-USO"
$PortadaGenerica = "portadas/BINATSA.png"   # para videos nuevos sin portada propia (se cambia después)

# 0. Git: si la PC no lo tiene, se instala solo (con winget o con el instalador oficial de Git para Windows)
if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
  Write-Host "Esta PC no tiene Git; lo instalo (puede pedir permiso de administrador)..."
  try {
    if (Get-Command winget -ErrorAction SilentlyContinue) {
      winget install --id Git.Git -e --silent --accept-package-agreements --accept-source-agreements
    } else {
      $rel = Invoke-RestMethod "https://api.github.com/repos/git-for-windows/git/releases/latest"
      $inst = $rel.assets | Where-Object { $_.name -match '^Git-.*-64-bit\.exe$' } | Select-Object -First 1
      $exe = Join-Path $env:TEMP $inst.name
      Invoke-WebRequest $inst.browser_download_url -OutFile $exe -UseBasicParsing
      if ((Get-AuthenticodeSignature $exe).Status -ne 'Valid') { throw "el instalador descargado no tiene una firma válida; no lo ejecuté." }
      Start-Process $exe -ArgumentList '/VERYSILENT', '/NORESTART' -Wait
    }
  } catch { Write-Host "No pude instalar Git solo: $($_.Exception.Message)" }
  $env:Path += ";$env:ProgramFiles\Git\cmd;$env:LOCALAPPDATA\Programs\Git\cmd"
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) { Write-Host "Instala Git desde https://git-scm.com/download/win y vuelve a correr la línea."; return }
  Write-Host "Git instalado."
}
if ((git --version) -match '(\d+)\.(\d+)' -and [version]"$($Matches[1]).$($Matches[2])" -lt [version]"2.34") {
  Write-Host "Tu Git es muy viejo. Actualízalo con:  winget upgrade --id Git.Git -e   y vuelve a correr la línea."; return
}

# 1. Leer la lista y revisar cada archivo en Descargas
$Plan = @()
foreach ($linea in $Videos) {
  if ($linea -match '^\s*(.+?)\s*<=\s*(.+?)\s*$') { $pedido = $Matches[1]; $archivo = $Matches[2] } else { $pedido = $archivo = $linea.Trim() }
  $base = ($pedido -replace '\.mp4$', '' -replace '_', '-').ToUpperInvariant()
  if ($pedido -notmatch '\.mp4$' -or $base -cnotmatch '^(MANUAL-[A-Z0-9][A-Z0-9-]*|BINATSA(-[A-Z0-9][A-Z0-9-]*)?)$') {
    Write-Host "Nombre no válido para GitHub: '$pedido'. Empieza con MANUAL- o BINATSA, usa letras sin acento, números y guiones, y termina en .mp4 (ejemplo: MANUAL-CLIENTE.mp4)."; return
  }
  if ($base -match '^MANUAL-(MANUAL|BINATSA)(-|$)') {   # la galería quita "manual-" del enlace: ?v=binatsa abriría el otro video
    Write-Host "Nombre no válido para GitHub: '$pedido'. Después de MANUAL- no puede ir MANUAL ni BINATSA: su enlace abriría otro video. Usa otro nombre."; return
  }
  if ($Plan.Base -contains $base) { Write-Host "$base.mp4 está dos veces en la lista; deja una sola línea."; return }
  $ruta = Join-Path $Descargas $archivo
  if (-not (Test-Path -LiteralPath $ruta -PathType Leaf)) { Write-Host "No encontré $ruta"; return }
  $item = Get-Item -LiteralPath $ruta; $mb = [math]::Round($item.Length / 1MB, 1)
  if ($item.Length -ge 100MB) { Write-Host "$archivo pesa $mb MB; GitHub no acepta 100 MB o más."; return }
  # Un archivo vacío, a medio bajar o que no es MP4 reemplazaría al manual bueno: los MP4 dicen "ftyp" en los bytes 5 a 8.
  $lector = [IO.File]::Open($item.FullName, 'Open', 'Read', 'ReadWrite'); $inicio = New-Object byte[] 8
  try { [void]$lector.Read($inicio, 0, 8) } finally { $lector.Dispose() }
  if ([Text.Encoding]::ASCII.GetString($inicio, 4, 4) -cne 'ftyp') { Write-Host "$archivo no es un video MP4 (está vacío, incompleto o es otro tipo de archivo). No se subió nada."; return }
  $Plan += [pscustomobject]@{ Base = $base; Destino = "$base.mp4"; Ruta = $ruta; Bytes = $item.Length; MB = $mb; Fecha = $item.LastWriteTime; Url = "$Paginas/$base.mp4" }
}

function Get-Publicados { @(git -C $Carpeta ls-tree --name-only HEAD MANUALES-DE-USO/ | Split-Path -Leaf) }

# Copia los videos y, a los nuevos, les agrega su línea en index.html
function Add-Videos {
  $publicados = Get-Publicados
  $index = Join-Path $Carpeta "index.html"
  $carpetaVideos = Join-Path $Carpeta "MANUALES-DE-USO"
  New-Item $carpetaVideos -ItemType Directory -Force | Out-Null
  foreach ($p in $Plan) {
    Copy-Item -LiteralPath $p.Ruta (Join-Path $carpetaVideos $p.Destino) -Force
    if ($publicados -contains $p.Destino) { continue }
    $id = $p.Base.ToLowerInvariant()   # la galería lo abre con ?v=manual-x y con ?v=x
    $nombre = $p.Base -replace '^(MANUAL|BINATSA)-', '' -replace '-+', ' '
    $nueva = "    { id: '$id', nombre: '$nombre', video: 'MANUALES-DE-USO/$($p.Destino)', portada: '$PortadaGenerica' },"
    $lineas = [Collections.Generic.List[string]](Get-Content $index -Encoding UTF8)
    $ultima = $lineas.FindLastIndex([Predicate[string]]{ param($l) $l -match "^\s*\{ id: '" })
    if ($ultima -lt 0) { Write-Host "Aviso: no encontré la lista de videos en index.html; agrega '$($p.Destino)' a mano."; continue }
    $lineas.Insert($ultima + 1, $nueva)
    [IO.File]::WriteAllText($index, ($lineas -join "`n") + "`n", (New-Object Text.UTF8Encoding $false))
    Write-Host "index.html: agregado '$nombre' (con la portada genérica; cámbiala después)"
  }
  git -C $Carpeta add --sparse MANUALES-DE-USO index.html
}

try {
  # 2. Copia limpia del repo, sin bajar los videos ya publicados (son más de 500 MB y no hacen falta)
  if (Test-Path $Carpeta) { Remove-Item $Carpeta -Recurse -Force }
  git clone -q --depth 1 --filter=blob:none --sparse $Repo $Carpeta
  if ($LASTEXITCODE -ne 0) { Write-Host "No se pudo clonar el repo (revisa tu internet e inicia sesión en GitHub como Vuneit450)."; return }
  git -C $Carpeta config user.name  $Autor
  git -C $Carpeta config user.email $Correo

  Write-Host ""
  $publicados = Get-Publicados
  foreach ($p in $Plan) {
    $accion = if ($publicados -contains $p.Destino) { "REEMPLAZA " } else { "NUEVO     " }
    Write-Host ("{0} {1}  <=  {2}  ({3} MB, modificado {4})" -f $accion, $p.Destino, (Split-Path $p.Ruta -Leaf), $p.MB, $p.Fecha)
  }
  Write-Host ""
  Write-Host "Revisa que las fechas sean las de los videos NUEVOS."
  $resp = Read-Host "¿Subo estos $($Plan.Count) videos? (s/n)"
  if ($resp -ne "s") { Write-Host "Cancelado. No se subió nada."; return }

  # 3. Subir (como Jonathan Frias, cuenta Vuneit450). Si alguien publicó algo mientras tanto (otro hilo u otra PC),
  #    se parte de lo nuevo y se vuelven a agregar los videos: así no hay choques que resolver.
  $subido = $false
  foreach ($intento in 1..4) {
    Add-Videos
    git -C $Carpeta commit -q -m "Manuales en video: $($Plan.Destino -join ', ')"
    if ($LASTEXITCODE -ne 0) { Write-Host "No hubo cambios: los archivos son iguales a los publicados."; return }
    git -C $Carpeta push -q --no-thin origin HEAD:main   # --no-thin: sin él, git baja el video viejo para comparar
    if ($LASTEXITCODE -eq 0) { $subido = $true; break }
    $antes = git -C $Carpeta rev-parse HEAD~1
    git -C $Carpeta fetch -q --depth 1 origin main
    if ($LASTEXITCODE -ne 0 -or $antes -eq (git -C $Carpeta rev-parse FETCH_HEAD)) { break }   # nadie publicó: el problema es otro
    Write-Host "El repo cambió mientras tanto; parto de lo nuevo y reintento ($intento de 4)..."
    Remove-Item (Join-Path $Carpeta "MANUALES-DE-USO") -Recurse -Force
    git -C $Carpeta reset -q --hard FETCH_HEAD
    Start-Sleep -Seconds (2 * $intento)
  }
  if (-not $subido) { Write-Host "El push falló. Revisa tu internet y que hayas iniciado sesión como Vuneit450, y vuelve a correr la línea."; return }
} finally {
  if (Test-Path $Carpeta) { Remove-Item $Carpeta -Recurse -Force -ErrorAction SilentlyContinue }
}

# 4. Comprobar los links (GitHub Pages suele tardar 1-3 min; se espera hasta 6)
Write-Host ""
Write-Host "Subido. Esperando a que GitHub Pages publique..."
$faltan = $Plan
foreach ($vuelta in 1..18) {
  Start-Sleep -Seconds 20
  $faltan = @($faltan | Where-Object {
    $largo = -1
    try { $largo = [long]"$((Invoke-WebRequest -Uri $_.Url -Method Head -UseBasicParsing -TimeoutSec 30).Headers['Content-Length'])" } catch { }   # 404 mientras publica
    if ($largo -eq $_.Bytes) { Write-Host "OK      $($_.Url)"; $false } else { $true }
  })
  if (-not $faltan) { break }
}
foreach ($p in $faltan) { Write-Host "AÚN NO  $($p.Url) (GitHub Pages no termina; revisa el link en unos minutos)" }
}
