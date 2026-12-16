param(
    [string] $NodePath,
    [switch] $Interactive
)

$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$dist = Join-Path $project 'dist'
$buildLock = $null
$stage = $null
$exitCode = 0

function Invoke-Checked {
    param([string] $Program, [string[]] $Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program exited with code $LASTEXITCODE."
    }
}

Push-Location -LiteralPath $project
try {
    $nodeCommand = Get-Command node.exe -ErrorAction SilentlyContinue
    $node = if ($nodeCommand) { $nodeCommand.Source } else { $NodePath }
    if (!$node -or !(Test-Path -LiteralPath $node -PathType Leaf)) {
        throw 'Install Node.js 24 or newer, then run the packer again.'
    }
    $nodeVersion = & $node --version
    if ($LASTEXITCODE -ne 0 -or $nodeVersion -notmatch '^v(\d+)\.' -or [int] $Matches[1] -lt 24) {
        throw "Node.js 24 or newer is required. Found $nodeVersion."
    }
    $env:Path = "$(Split-Path -Parent $node);$env:Path"

    $localNpm = Join-Path $project '.npm\npm.cmd'
    if (Test-Path -LiteralPath $localNpm -PathType Leaf) {
        $env:Path = "$(Split-Path -Parent $localNpm);$env:Path"
    }
    $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
    if (!$npm) {
        throw 'npm.cmd is missing. Install Node.js with npm, then run the packer again.'
    }

    $null = New-Item -ItemType Directory -Path $dist -Force
    $lockPath = Join-Path $dist '.pack-portable.lock'
    try {
        $buildLock = [IO.File]::Open($lockPath, 'OpenOrCreate', 'ReadWrite', 'None')
    } catch [IO.IOException] {
        throw 'A KazeView build is using the output folder. Try again when it finishes.'
    }

    $package = Get-Content -LiteralPath 'package.json' -Raw -Encoding UTF8 | ConvertFrom-Json
    $version = $package.version
    if ($version -notmatch '^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$') {
        throw 'package.json contains an unsupported version.'
    }

    $builderCache = Join-Path $project '.npm\builder-cache'
    if (!$env:ELECTRON_BUILDER_CACHE -and (Test-Path -LiteralPath $builderCache -PathType Container)) {
        $env:ELECTRON_BUILDER_CACHE = $builderCache
    }

    $dependenciesMatch = $true
    foreach ($dependency in $package.devDependencies.PSObject.Properties) {
        $installedPath = Join-Path 'node_modules' "$($dependency.Name)\package.json"
        if (!(Test-Path -LiteralPath $installedPath -PathType Leaf) -or
            (Get-Content -LiteralPath $installedPath -Raw -Encoding UTF8 | ConvertFrom-Json).version -ne $dependency.Value) {
            $dependenciesMatch = $false
            break
        }
    }
    if (!$dependenciesMatch) {
        Write-Host 'Installing dependencies from package-lock.json...'
        Invoke-Checked $npm.Source @('ci', '--include=dev')
    }

    $runtime = 'node_modules\electron\dist'
    $runtimeVersion = Join-Path $runtime 'version'
    if (!(Test-Path -LiteralPath (Join-Path $runtime 'electron.exe') -PathType Leaf) -or
        !(Test-Path -LiteralPath $runtimeVersion -PathType Leaf) -or
        (Get-Content -LiteralPath $runtimeVersion -Raw).Trim() -ne $package.devDependencies.electron) {
        Write-Host 'Installing the configured Electron runtime...'
        Invoke-Checked $node @('node_modules/electron/install.js')
    }

    $stageName = '.pack-' + [Guid]::NewGuid().ToString('N')
    $stage = Join-Path $dist $stageName
    Write-Host "Building KazeView v$version..."
    Invoke-Checked $npm.Source @('run', 'pack', '--', "--config.directories.output=dist/$stageName")
    Invoke-Checked $node @('verify-release.cjs', "dist/$stageName", '--package-only')

    $artifact = $package.build.win.artifactName
    $built = Join-Path $stage $artifact
    $output = Join-Path (Join-Path $dist "local-builds") "v$version"
    $null = New-Item -ItemType Directory -Path $output -Force
    $destination = Join-Path $output $artifact
    $hash = (Get-FileHash -LiteralPath $built -Algorithm SHA256).Hash.ToLowerInvariant()
    $pending = Join-Path $output "$stageName.exe"
    try {
        [IO.File]::Copy($built, $pending)
        if ((Get-FileHash -LiteralPath $pending -Algorithm SHA256).Hash -ne $hash) {
            throw 'The copied artifact failed its SHA-256 check.'
        }
        if ([IO.File]::Exists($destination)) {
            [IO.File]::Replace($pending, $destination, [NullString]::Value)
        } else {
            [IO.File]::Move($pending, $destination)
        }
    } finally {
        if ([IO.File]::Exists($pending)) { [IO.File]::Delete($pending) }
    }

    Write-Host "Done: $destination" -ForegroundColor Green
    Write-Host "SHA-256: $hash"
    $absoluteStage = [IO.Path]::GetFullPath($stage)
    if ((Split-Path -Parent $absoluteStage) -eq (Resolve-Path -LiteralPath $dist).Path -and
        (Split-Path -Leaf $absoluteStage) -eq $stageName) {
        Remove-Item -LiteralPath $absoluteStage -Recurse -Force
    }
    if ($Interactive) { Start-Process -FilePath explorer.exe -ArgumentList ('"' + $output + '"') }
} catch {
    $exitCode = 1
    Write-Host $_.Exception.Message -ForegroundColor Red
    if ($stage -and (Test-Path -LiteralPath $stage)) {
        Write-Host "Build files for troubleshooting: $stage"
    }
} finally {
    if ($buildLock) { $buildLock.Dispose() }
    Pop-Location
    if ($Interactive) { $null = Read-Host 'Press Enter to close' }
}
exit $exitCode
