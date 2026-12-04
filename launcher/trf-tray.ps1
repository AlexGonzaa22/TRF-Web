#requires -version 5.1
<#
  Terminal RF — lanzador con icono en la bandeja del sistema (Windows).

  Doble clic en TRF-Web.bat (o el acceso directo del escritorio) y aparece un
  icono junto al reloj:
    verde = servidor en marcha · gris = detenido · rojo = error
  Clic derecho: abrir terminal, copiar la dirección para móviles, iniciar /
  detener / reiniciar, configuración, ver registro, salir.

  Sin dependencias: PowerShell 5.1 + WinForms, incluidos en Windows 10/11.
  Configuración: launcher\config.json (ignorado por Git). La contraseña Telnet
  se guarda cifrada con DPAPI (solo la descifra este usuario en este equipo) y
  se pasa al servidor por variable de entorno, nunca por línea de comandos.

  Parámetros:
    -InstallShortcut   crea launcher\trf.ico y el acceso directo del escritorio
#>
param([switch]$InstallShortcut)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

$Root       = Split-Path -Parent $PSScriptRoot
$ConfigPath = Join-Path $PSScriptRoot 'config.json'
$IconPath   = Join-Path $PSScriptRoot 'trf.ico'
$LogDir     = Join-Path $Root 'logs'
$LogFile    = Join-Path $LogDir 'server.log'
$ErrFile    = Join-Path $LogDir 'server.err.log'
$Python     = Join-Path $Root 'backend\.venv\Scripts\python.exe'
$MainPy     = Join-Path $Root 'backend\main.py'
$Launcher   = Join-Path $Root 'TRF-Web.bat'
$AppName    = 'Terminal RF'

# ------------------------------------------------------------------- icono
function New-TrayIcon([string]$color) {
    $bmp = New-Object System.Drawing.Bitmap 32, 32
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = 'AntiAlias'
    $g.TextRenderingHint = 'AntiAliasGridFit'
    $g.Clear([System.Drawing.Color]::Transparent)
    $bg = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#14171a'))
    $g.FillRectangle($bg, 0, 0, 32, 32)
    $band = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#ffc21a'))
    $g.FillRectangle($band, 3, 3, 26, 17)
    $ink = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml('#14171a'))
    $font = New-Object System.Drawing.Font('Segoe UI', 9, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $g.DrawString('RF', $font, $ink, 7, 5)
    $dot = New-Object System.Drawing.SolidBrush ([System.Drawing.ColorTranslator]::FromHtml($color))
    $g.FillEllipse($dot, 10, 21, 11, 11)
    $g.Dispose()
    return [System.Drawing.Icon]::FromHandle($bmp.GetHicon())
}

$Icons = @{
    running = New-TrayIcon '#30c27a'
    stopped = New-TrayIcon '#9aa0a6'
    error   = New-TrayIcon '#e5484d'
}

function Save-IconFile {
    $fs = [System.IO.File]::Create($IconPath)
    try { $Icons.running.Save($fs) } finally { $fs.Close() }
}

function Install-Shortcut([string]$folder, [string]$name) {
    $shell = New-Object -ComObject WScript.Shell
    $lnk = $shell.CreateShortcut((Join-Path $folder "$name.lnk"))
    $lnk.TargetPath = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
    $lnk.Arguments = "-NoProfile -STA -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$PSCommandPath`""
    $lnk.WorkingDirectory = $Root
    if (Test-Path $IconPath) { $lnk.IconLocation = $IconPath }
    $lnk.Description = 'Terminal RF para navegador (servidor puente Telnet)'
    $lnk.Save()
}

if ($InstallShortcut) {
    Save-IconFile
    Install-Shortcut ([Environment]::GetFolderPath('Desktop')) $AppName
    Write-Host "Acceso directo '$AppName' creado en el escritorio."
    exit 0
}

# ----------------------------------------------------------- una sola copia
$created = $false
$mutex = New-Object System.Threading.Mutex($true, 'Local\TRF-Web-Tray', [ref]$created)
if (-not $created) {
    [System.Windows.Forms.MessageBox]::Show("$AppName ya está en marcha.`nBusca su icono junto al reloj.", $AppName) | Out-Null
    exit 0
}

# ------------------------------------------------------------ configuración
$Defaults = [ordered]@{
    telnetHost       = '127.0.0.1'
    telnetPort       = 23
    telnetUser       = ''
    telnetPassEnc    = ''
    listenHost       = '0.0.0.0'
    listenPort       = 8000
    accessToken      = ''
    debug            = $false
    autoStart        = $true
    openBrowser      = $true
    startWithWindows = $false
}

function Get-Config {
    $c = [ordered]@{}
    foreach ($k in $Defaults.Keys) { $c[$k] = $Defaults[$k] }
    if (Test-Path $ConfigPath) {
        try {
            $json = Get-Content -Raw -Path $ConfigPath | ConvertFrom-Json
            foreach ($p in $json.PSObject.Properties) { if ($c.Contains($p.Name)) { $c[$p.Name] = $p.Value } }
        } catch { }
    }
    return $c
}

function Save-Config($c) {
    ($c | ConvertTo-Json) | Set-Content -Path $ConfigPath -Encoding UTF8
}

function Protect-Text([string]$plain) {
    if (-not $plain) { return '' }
    return (ConvertTo-SecureString $plain -AsPlainText -Force | ConvertFrom-SecureString)
}

function Unprotect-Text([string]$enc) {
    if (-not $enc) { return '' }
    try {
        $secure = ConvertTo-SecureString $enc
        $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
        try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
        finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
    } catch { return '' }
}

$Config = Get-Config

# ----------------------------------------------------------------- servidor
$script:Server = $null
$script:WantRunning = $false

function Test-PortFree([int]$port) {
    $l = $null
    try {
        $l = New-Object System.Net.Sockets.TcpListener([System.Net.IPAddress]::Any, $port)
        $l.Start(); return $true
    } catch { return $false } finally { if ($l) { $l.Stop() } }
}

function Get-LocalUrl { "http://127.0.0.1:$($Config.listenPort)/modern" }

function Get-LanUrls {
    $urls = @()
    try {
        $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction Stop |
            Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and
                           $_.InterfaceAlias -notlike '*vEthernet*' -and $_.InterfaceAlias -notlike '*Loopback*' }
        foreach ($ip in $ips) { $urls += "http://$($ip.IPAddress):$($Config.listenPort)/modern" }
    } catch { }
    return $urls
}

function Start-Server {
    if ($script:Server -and -not $script:Server.HasExited) { return }
    if (-not (Test-Path $Python)) {
        Set-State 'error' 'Falta Python. Ejecuta Instalar.bat.'
        return
    }
    if (-not (Test-PortFree ([int]$Config.listenPort))) {
        Set-State 'error' "El puerto $($Config.listenPort) está ocupado. Cámbialo en Configuración."
        return
    }
    New-Item -ItemType Directory -Force -Path $LogDir | Out-Null
    $env:PYTHONUNBUFFERED   = '1'
    $env:RF_TELNET_HOST     = [string]$Config.telnetHost
    $env:RF_TELNET_PORT     = [string]$Config.telnetPort
    $env:RF_LISTEN_HOST     = [string]$Config.listenHost
    $env:RF_LISTEN_PORT     = [string]$Config.listenPort
    $env:RF_TELNET_USER     = [string]$Config.telnetUser
    $env:RF_TELNET_PASS     = Unprotect-Text ([string]$Config.telnetPassEnc)
    $env:RF_ACCESS_TOKEN    = [string]$Config.accessToken
    $env:RF_DEBUG_IO        = $(if ($Config.debug) { '1' } else { '' })
    try {
        $script:Server = Start-Process -FilePath $Python -ArgumentList "`"$MainPy`"" `
            -WorkingDirectory $Root -WindowStyle Hidden -PassThru `
            -RedirectStandardOutput $LogFile -RedirectStandardError $ErrFile
        $script:WantRunning = $true
        Set-State 'running' "En marcha en el puerto $($Config.listenPort)"
    } catch {
        Set-State 'error' "No se pudo iniciar: $($_.Exception.Message)"
    } finally {
        $env:RF_TELNET_PASS = ''   # the child already has its copy
    }
}

function Stop-Server {
    $script:WantRunning = $false
    if ($script:Server -and -not $script:Server.HasExited) {
        try { Stop-Process -Id $script:Server.Id -Force -ErrorAction Stop } catch { }
    }
    $script:Server = $null
    Set-State 'stopped' 'Detenido'
}

function Restart-Server { Stop-Server; Start-Sleep -Milliseconds 400; Start-Server }

# ------------------------------------------------------------------ bandeja
$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Text = $AppName
$tray.Icon = $Icons.stopped
$tray.Visible = $true

$menu = New-Object System.Windows.Forms.ContextMenuStrip
function Add-Item([string]$text, [scriptblock]$action) {
    $item = New-Object System.Windows.Forms.ToolStripMenuItem $text
    if ($action) { $item.add_Click($action) }
    [void]$menu.Items.Add($item)
    return $item
}

$miStatus = Add-Item 'Detenido' $null
$miStatus.Enabled = $false
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$miOpen = Add-Item 'Abrir terminal en el navegador' { Start-Process (Get-LocalUrl) }
$miOpen.Font = New-Object System.Drawing.Font($miOpen.Font, [System.Drawing.FontStyle]::Bold)
$miLan = Add-Item 'Dirección para móviles' $null
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
$miStart = Add-Item 'Iniciar servidor' { Start-Server }
$miStop = Add-Item 'Detener servidor' { Stop-Server }
[void](Add-Item 'Reiniciar servidor' { Restart-Server })
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
[void](Add-Item 'Configuración…' { Show-Settings })
[void](Add-Item 'Ver registro' {
    if (Test-Path $LogFile) { Start-Process notepad.exe -ArgumentList "`"$LogFile`"" }
    if ((Test-Path $ErrFile) -and (Get-Item $ErrFile).Length -gt 0) { Start-Process notepad.exe -ArgumentList "`"$ErrFile`"" }
})
[void]$menu.Items.Add((New-Object System.Windows.Forms.ToolStripSeparator))
[void](Add-Item 'Salir' {
    Stop-Server
    $tray.Visible = $false
    [System.Windows.Forms.Application]::Exit()
})

$menu.add_Opening({
    $miLan.DropDownItems.Clear()
    $urls = Get-LanUrls
    if (-not $urls) {
        $none = $miLan.DropDownItems.Add('Sin red local detectada')
        $none.Enabled = $false
    }
    foreach ($u in $urls) {
        $sub = $miLan.DropDownItems.Add("Copiar  $u")
        $sub.Tag = $u
        $sub.add_Click({ param($s, $e) [System.Windows.Forms.Clipboard]::SetText($s.Tag); Show-Balloon 'Dirección copiada' $s.Tag })
    }
    $running = $script:Server -and -not $script:Server.HasExited
    $miStart.Enabled = -not $running
    $miStop.Enabled = $running
})

$tray.ContextMenuStrip = $menu
$tray.add_MouseDoubleClick({ Start-Process (Get-LocalUrl) })

function Show-Balloon([string]$title, [string]$text, [string]$kind = 'Info') {
    $tray.BalloonTipTitle = $title
    $tray.BalloonTipText = $text
    $tray.BalloonTipIcon = $kind
    $tray.ShowBalloonTip(3000)
}

function Set-State([string]$state, [string]$text) {
    $tray.Icon = $Icons[$state]
    $label = "$AppName — $text"
    $tray.Text = $label.Substring(0, [Math]::Min(63, $label.Length))  # NotifyIcon limit
    $miStatus.Text = $text
    if ($state -eq 'error') { Show-Balloon $AppName $text 'Error' }
}

# Detects a server that died on its own (wrong host, crash...).
$watch = New-Object System.Windows.Forms.Timer
$watch.Interval = 2000
$watch.add_Tick({
    if ($script:WantRunning -and $script:Server -and $script:Server.HasExited) {
        $script:WantRunning = $false
        Set-State 'error' 'El servidor se ha parado. Mira «Ver registro».'
    }
})
$watch.Start()

# ------------------------------------------------------ ventana de ajustes
function Show-Settings {
    $f = New-Object System.Windows.Forms.Form
    $f.Text = "$AppName — Configuración"
    $f.StartPosition = 'CenterScreen'
    $f.FormBorderStyle = 'FixedDialog'
    $f.MaximizeBox = $false
    $f.MinimizeBox = $false
    $f.AutoSize = $true
    $f.AutoSizeMode = 'GrowAndShrink'
    $f.Padding = New-Object System.Windows.Forms.Padding 12
    $f.Font = New-Object System.Drawing.Font('Segoe UI', 10)
    if (Test-Path $IconPath) { $f.Icon = New-Object System.Drawing.Icon $IconPath } else { $f.Icon = $Icons.running }

    $t = New-Object System.Windows.Forms.TableLayoutPanel
    $t.ColumnCount = 2
    $t.AutoSize = $true
    $t.Dock = 'Fill'

    $script:row = 0
    function Add-Field([string]$label, $control, [string]$hint = '') {
        $l = New-Object System.Windows.Forms.Label
        $l.Text = $label
        $l.AutoSize = $true
        $l.Anchor = 'Left'
        $l.Margin = New-Object System.Windows.Forms.Padding 3, 8, 12, 3
        $control.Width = 260
        $control.Margin = New-Object System.Windows.Forms.Padding 3, 5, 3, 3
        $t.Controls.Add($l, 0, $script:row)
        $t.Controls.Add($control, 1, $script:row)
        $script:row++
        if ($hint) {
            $h = New-Object System.Windows.Forms.Label
            $h.Text = $hint
            $h.AutoSize = $true
            $h.MaximumSize = New-Object System.Drawing.Size 280, 0
            $h.ForeColor = [System.Drawing.Color]::DimGray
            $h.Font = New-Object System.Drawing.Font('Segoe UI', 8.5)
            $t.Controls.Add($h, 1, $script:row)
            $script:row++
        }
    }
    function New-Number([int]$value) {
        $n = New-Object System.Windows.Forms.NumericUpDown
        $n.Minimum = 1; $n.Maximum = 65535; $n.Value = $value
        return $n
    }
    function New-Text([string]$value) {
        $x = New-Object System.Windows.Forms.TextBox
        $x.Text = $value
        return $x
    }
    function Add-Title([string]$text) {
        $l = New-Object System.Windows.Forms.Label
        $l.Text = $text
        $l.AutoSize = $true
        $l.Font = New-Object System.Drawing.Font('Segoe UI', 10, [System.Drawing.FontStyle]::Bold)
        $l.Margin = New-Object System.Windows.Forms.Padding 3, 12, 3, 2
        $t.Controls.Add($l, 0, $script:row)
        $t.SetColumnSpan($l, 2)
        $script:row++
    }

    Add-Title 'Terminal (Telnet)'
    $tbHost = New-Text $Config.telnetHost
    Add-Field 'Servidor' $tbHost 'IP o nombre del equipo con el TRF. WSL en este PC: 127.0.0.1'
    $nuPort = New-Number ([int]$Config.telnetPort)
    Add-Field 'Puerto' $nuPort
    $tbUser = New-Text $Config.telnetUser
    Add-Field 'Usuario' $tbUser 'Opcional: inicio de sesión automático.'
    $tbPass = New-Text ''
    $tbPass.UseSystemPasswordChar = $true
    $passHint = $(if ($Config.telnetPassEnc) { 'Guardada (cifrada). Déjala vacía para no cambiarla.' } else { 'Opcional.' })
    Add-Field 'Contraseña' $tbPass $passHint
    $cbClearPass = New-Object System.Windows.Forms.CheckBox
    $cbClearPass.Text = 'Borrar la contraseña guardada'
    $cbClearPass.AutoSize = $true
    $cbClearPass.Visible = [bool]$Config.telnetPassEnc
    Add-Field '' $cbClearPass

    $btTest = New-Object System.Windows.Forms.Button
    $btTest.Text = 'Probar conexión'
    $btTest.AutoSize = $true
    $btTest.add_Click({
        $client = New-Object System.Net.Sockets.TcpClient
        try {
            $ok = $client.ConnectAsync($tbHost.Text.Trim(), [int]$nuPort.Value).Wait(2500)
            if ($ok -and $client.Connected) {
                [System.Windows.Forms.MessageBox]::Show('Conexión correcta con el terminal.', $AppName, 'OK', 'Information') | Out-Null
            } else { throw 'tiempo agotado' }
        } catch {
            [System.Windows.Forms.MessageBox]::Show("No responde $($tbHost.Text):$($nuPort.Value).`nComprueba que el TRF / WSL está arrancado.", $AppName, 'OK', 'Warning') | Out-Null
        } finally { $client.Close() }
    })
    Add-Field '' $btTest

    Add-Title 'Navegador'
    $nuWeb = New-Number ([int]$Config.listenPort)
    Add-Field 'Puerto web' $nuWeb
    $cbLan = New-Object System.Windows.Forms.CheckBox
    $cbLan.Text = 'Permitir móviles de la red local'
    $cbLan.AutoSize = $true
    $cbLan.Checked = ($Config.listenHost -ne '127.0.0.1')
    Add-Field 'Acceso' $cbLan 'Windows puede pedir permiso del cortafuegos la primera vez.'
    $tbToken = New-Text $Config.accessToken
    Add-Field 'Clave de acceso' $tbToken 'Opcional. Si la pones, abre /modern?token=CLAVE una vez en cada móvil.'

    Add-Title 'Arranque'
    $cbAuto = New-Object System.Windows.Forms.CheckBox
    $cbAuto.Text = 'Iniciar el servidor al abrir el lanzador'; $cbAuto.AutoSize = $true; $cbAuto.Checked = [bool]$Config.autoStart
    Add-Field '' $cbAuto
    $cbBrowser = New-Object System.Windows.Forms.CheckBox
    $cbBrowser.Text = 'Abrir el navegador al iniciar'; $cbBrowser.AutoSize = $true; $cbBrowser.Checked = [bool]$Config.openBrowser
    Add-Field '' $cbBrowser
    $cbWin = New-Object System.Windows.Forms.CheckBox
    $cbWin.Text = 'Arrancar con Windows'; $cbWin.AutoSize = $true; $cbWin.Checked = [bool]$Config.startWithWindows
    Add-Field '' $cbWin
    $cbDebug = New-Object System.Windows.Forms.CheckBox
    $cbDebug.Text = 'Registro detallado (diagnóstico)'; $cbDebug.AutoSize = $true; $cbDebug.Checked = [bool]$Config.debug
    Add-Field '' $cbDebug

    $buttons = New-Object System.Windows.Forms.FlowLayoutPanel
    $buttons.FlowDirection = 'RightToLeft'
    $buttons.AutoSize = $true
    $buttons.Dock = 'Fill'
    $btSave = New-Object System.Windows.Forms.Button
    $btSave.Text = 'Guardar'; $btSave.AutoSize = $true
    $btCancel = New-Object System.Windows.Forms.Button
    $btCancel.Text = 'Cancelar'; $btCancel.AutoSize = $true
    $btCancel.DialogResult = 'Cancel'
    $buttons.Controls.Add($btSave)
    $buttons.Controls.Add($btCancel)
    $t.Controls.Add($buttons, 0, $script:row)
    $t.SetColumnSpan($buttons, 2)

    $btSave.add_Click({
        if (-not $tbHost.Text.Trim()) {
            [System.Windows.Forms.MessageBox]::Show('Indica el servidor del terminal.', $AppName) | Out-Null
            return
        }
        $Config.telnetHost = $tbHost.Text.Trim()
        $Config.telnetPort = [int]$nuPort.Value
        $Config.telnetUser = $tbUser.Text.Trim()
        if ($cbClearPass.Checked) { $Config.telnetPassEnc = '' }
        elseif ($tbPass.Text) { $Config.telnetPassEnc = Protect-Text $tbPass.Text }
        $Config.listenPort = [int]$nuWeb.Value
        $Config.listenHost = $(if ($cbLan.Checked) { '0.0.0.0' } else { '127.0.0.1' })
        $Config.accessToken = $tbToken.Text.Trim()
        $Config.autoStart = $cbAuto.Checked
        $Config.openBrowser = $cbBrowser.Checked
        $Config.debug = $cbDebug.Checked
        $Config.startWithWindows = $cbWin.Checked
        Save-Config $Config
        Set-StartWithWindows $cbWin.Checked
        $f.DialogResult = 'OK'
        $f.Close()
    })

    $f.Controls.Add($t)
    $f.AcceptButton = $btSave
    $f.CancelButton = $btCancel
    if ($f.ShowDialog() -eq 'OK' -and $script:WantRunning) {
        Restart-Server
        Show-Balloon $AppName 'Configuración guardada. Servidor reiniciado.'
    }
    $f.Dispose()
}

function Set-StartWithWindows([bool]$on) {
    $startup = [Environment]::GetFolderPath('Startup')
    $lnk = Join-Path $startup "$AppName.lnk"
    if ($on) { Install-Shortcut $startup $AppName }
    elseif (Test-Path $lnk) { Remove-Item $lnk -Force }
}

# ------------------------------------------------------------------ arranque
if (-not (Test-Path $ConfigPath)) {
    Save-Config $Config
    Show-Settings   # first run: let the user check the terminal address
}
if ($Config.autoStart) {
    Start-Server
    if ($script:WantRunning -and $Config.openBrowser) {
        Start-Sleep -Seconds 2
        Start-Process (Get-LocalUrl)
    }
} else {
    Set-State 'stopped' 'Detenido'
}
Show-Balloon $AppName 'Clic derecho en este icono para abrir, configurar o detener.'

$appContext = New-Object System.Windows.Forms.ApplicationContext
try {
    [System.Windows.Forms.Application]::Run($appContext)
} finally {
    Stop-Server
    $tray.Dispose()
    $mutex.ReleaseMutex()
}
