param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('status', 'install-node', 'install-opencode', 'configure')]
    [string]$Action,
    [Parameter(Mandatory = $true)]
    [string]$OllamaHost,
    [string]$ConfigPath = (Join-Path $HOME '.config\opencode\opencode.json')
)

$ErrorActionPreference = 'Stop'
if ($OllamaHost -notmatch '^[a-zA-Z0-9][a-zA-Z0-9.-]*$' -or
    $OllamaHost -in @('localhost', '127.0.0.1')) {
    throw 'Set OllamaHost to the Ubuntu server LAN address or DNS name.'
}
$baseUrl = "http://${OllamaHost}:11434/v1"
$env:PATH = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
    [Environment]::GetEnvironmentVariable('Path', 'User') + ';' +
    (Join-Path $env:APPDATA 'npm') + ';' + $env:PATH

function Test-Configuration {
    $jsoncPath = [System.IO.Path]::ChangeExtension($ConfigPath, '.jsonc')
    if (Test-Path -LiteralPath $jsoncPath) {
        throw "An OpenCode JSONC configuration exists at $jsoncPath. Configure the Ollama provider manually; it will not be overwritten."
    }
    if (-not (Test-Path -LiteralPath $ConfigPath)) { return $false }
    try {
        $config = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
    } catch {
        throw "Cannot parse $ConfigPath. Fix the JSON before running this playbook."
    }
    $provider = $config.provider.ollama
    if ($provider -and $provider.npm -eq '@ai-sdk/openai-compatible' -and
        $provider.options.baseURL -eq $baseUrl -and
        $provider.models.'qwen2.5-coder:7b' -and $provider.models.'qwen3:8b') {
        return $true
    }
    if ($provider -and $provider.npm -eq '@ai-sdk/openai-compatible' -and
        $provider.options.baseURL -eq 'http://127.0.0.1:11434/v1' -and
        $provider.models.'qwen2.5-coder:7b' -and $provider.models.'qwen3:8b') {
        return $false
    }
    throw "An OpenCode configuration already exists at $ConfigPath. Add the Ollama provider manually; the file will not be overwritten."
}

switch ($Action) {
    'status' {
        $node = [bool](Get-Command node.exe -ErrorAction SilentlyContinue) -and
            [bool](Get-Command npm.cmd -ErrorAction SilentlyContinue)
        $opencode = [bool](Get-Command opencode.cmd -ErrorAction SilentlyContinue) -or
            [bool](Get-Command opencode.exe -ErrorAction SilentlyContinue)
        @{ node = $node; opencode = $opencode; configured = (Test-Configuration) } | ConvertTo-Json -Compress
    }
    'install-node' {
        $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
        if (-not $winget) { throw 'Windows Package Manager (winget) is unavailable. Install it first and rerun the playbook.' }
        & $winget.Source install --id OpenJS.NodeJS.LTS --exact --accept-package-agreements --accept-source-agreements --disable-interactivity
        if ($LASTEXITCODE -ne 0) { throw "Node.js installation failed (winget exit code $LASTEXITCODE)." }
    }
    'install-opencode' {
        $npm = Get-Command npm.cmd -ErrorAction SilentlyContinue
        if (-not $npm) { throw 'npm.cmd was not found. Open a new PowerShell session after installing Node.js and rerun the playbook.' }
        & $npm.Source install -g opencode-ai
        if ($LASTEXITCODE -ne 0) { throw "OpenCode installation failed (npm exit code $LASTEXITCODE)." }
    }
    'configure' {
        if (Test-Configuration) { exit 0 }
        if (Test-Path -LiteralPath $ConfigPath) {
            $configuration = Get-Content -LiteralPath $ConfigPath -Raw | ConvertFrom-Json
            $configuration.provider.ollama.options.baseURL = $baseUrl
            $backup = $ConfigPath + '.before-direct-lan.' + [guid]::NewGuid().ToString('N') + '.bak'
            Copy-Item -LiteralPath $ConfigPath -Destination $backup
            $json = $configuration | ConvertTo-Json -Depth 100
            [System.IO.File]::WriteAllText($ConfigPath, $json, (New-Object System.Text.UTF8Encoding($false)))
            exit 0
        }
        $directory = Split-Path -Parent $ConfigPath
        New-Item -ItemType Directory -Force -Path $directory | Out-Null
        $configuration = @{
            '$schema' = 'https://opencode.ai/config.json'
            provider = @{
                ollama = @{
                    npm = '@ai-sdk/openai-compatible'
                    name = 'Ollama'
                    options = @{ baseURL = $baseUrl }
                    models = @{
                        'qwen2.5-coder:7b' = @{ name = 'Qwen2.5 Coder 7B' }
                        'qwen3:8b' = @{ name = 'Qwen3 8B' }
                    }
                }
            }
        }
        $json = $configuration | ConvertTo-Json -Depth 10
        $utf8 = New-Object System.Text.UTF8Encoding($false)
        $stream = [System.IO.File]::Open($ConfigPath, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write)
        try {
            $writer = New-Object System.IO.StreamWriter($stream, $utf8)
            try { $writer.Write($json) } finally { $writer.Dispose() }
        } finally { $stream.Dispose() }
    }
}
