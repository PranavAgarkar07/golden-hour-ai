# ═══════════════════════════════════════════════════════════════════════════════
#  GoldenHour AI — Automated Setup Script (Windows PowerShell)
#  Run: Right-click → "Run with PowerShell"
#  OR:  powershell -ExecutionPolicy Bypass -File setup.ps1
# ═══════════════════════════════════════════════════════════════════════════════

# Allow script execution
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force

# ── Colors / Helpers ──────────────────────────────────────────────────────────
function Write-Ok($msg)   { Write-Host "  [OK]  $msg" -ForegroundColor Green }
function Write-Info($msg) { Write-Host "  [>>]  $msg" -ForegroundColor Cyan }
function Write-Warn($msg) { Write-Host "  [!!]  $msg" -ForegroundColor Yellow }
function Write-Err($msg)  { Write-Host "  [XX]  $msg" -ForegroundColor Red }
function Write-Step($msg) { Write-Host "`n=====  $msg  =====" -ForegroundColor Blue }

# ── Banner ────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "  ██████╗  ██████╗ ██╗     ██████╗ ███████╗███╗  ██╗    █████╗ ██╗" -ForegroundColor Red
Write-Host "  ██╔════╝ ██╔═══██╗██║     ██╔══██╗██╔════╝████╗ ██║   ██╔══██╗██║" -ForegroundColor Red
Write-Host "  ██║  ███╗██║   ██║██║     ██║  ██║█████╗  ██╔██╗██║   ███████║██║" -ForegroundColor Red
Write-Host "  ╚██████╔╝╚██████╔╝███████╗██████╔╝███████╗██║ ╚███║   ██║  ██║██║" -ForegroundColor Red
Write-Host ""
Write-Host "  GoldenHour AI - Windows Automated Setup" -ForegroundColor White
Write-Host "  Requires: Windows 10/11 with PowerShell 5.1+" -ForegroundColor Gray
Write-Host ""

# ── Confirm we're in the right directory ─────────────────────────────────────
if (-not (Test-Path "backend\app.py")) {
    Write-Err "Please run this script from the golden-hour-ai\ project folder."
    Write-Err "Example: cd C:\Users\YourName\golden-hour-ai && powershell -File setup.ps1"
    Read-Host "Press Enter to exit"
    exit 1
}
Write-Ok "Project directory confirmed"

# ── STEP 1: Python 3.11+ ──────────────────────────────────────────────────────
Write-Step "STEP 1 - Python 3.11+"

$pythonCmd = $null
foreach ($cmd in @("python", "python3", "py")) {
    try {
        $ver = & $cmd --version 2>&1
        if ($ver -match "Python (\d+)\.(\d+)") {
            $major = [int]$Matches[1]
            $minor = [int]$Matches[2]
            if ($major -ge 3 -and $minor -ge 11) {
                $pythonCmd = $cmd
                Write-Ok "Python $($Matches[0].Replace('Python ','')) found"
                break
            }
        }
    } catch {}
}

if (-not $pythonCmd) {
    Write-Warn "Python 3.11+ not found."
    Write-Info "Opening Python download page..."
    Start-Process "https://www.python.org/downloads/"
    Write-Host ""
    Write-Host "  Please:" -ForegroundColor Yellow
    Write-Host "  1. Download Python 3.11 or higher from the page that just opened" -ForegroundColor Yellow
    Write-Host "  2. Run the installer — CHECK 'Add Python to PATH'" -ForegroundColor Yellow
    Write-Host "  3. Close and reopen PowerShell" -ForegroundColor Yellow
    Write-Host "  4. Run this script again" -ForegroundColor Yellow
    Read-Host "`n  Press Enter to exit and complete Python installation"
    exit 1
}

# ── STEP 2: uv ────────────────────────────────────────────────────────────────
Write-Step "STEP 2 - uv (Python Package Manager)"

if (-not (Get-Command uv -ErrorAction SilentlyContinue)) {
    Write-Info "Installing uv..."
    try {
        powershell -ExecutionPolicy Bypass -Command "irm https://astral.sh/uv/install.ps1 | iex"
        # Refresh PATH
        $env:PATH = [System.Environment]::GetEnvironmentVariable("PATH", "User") + ";" + $env:PATH
    } catch {
        Write-Err "uv installation failed: $_"
        Write-Warn "Try manually: Open PowerShell as Admin and run:"
        Write-Host '  powershell -ExecutionPolicy Bypass -Command "irm https://astral.sh/uv/install.ps1 | iex"' -ForegroundColor Yellow
        exit 1
    }
}

if (Get-Command uv -ErrorAction SilentlyContinue) {
    Write-Ok "uv found: $(uv --version)"
} else {
    Write-Err "uv not found after install. Please restart PowerShell and run again."
    exit 1
}

# ── STEP 3: Node.js 18+ ───────────────────────────────────────────────────────
Write-Step "STEP 3 - Node.js 18+"

$nodeOk = $false
if (Get-Command node -ErrorAction SilentlyContinue) {
    $nodeVer = node --version
    if ($nodeVer -match "v(\d+)") {
        if ([int]$Matches[1] -ge 18) {
            Write-Ok "Node.js $nodeVer found"
            $nodeOk = $true
        } else {
            Write-Warn "Node.js $nodeVer is too old (need v18+)"
        }
    }
}

if (-not $nodeOk) {
    Write-Info "Opening Node.js download page..."
    Start-Process "https://nodejs.org/en/download"
    Write-Host ""
    Write-Host "  Please:" -ForegroundColor Yellow
    Write-Host "  1. Download the LTS version from the page that just opened" -ForegroundColor Yellow
    Write-Host "  2. Run the .msi installer (keep all defaults)" -ForegroundColor Yellow
    Write-Host "  3. Close and reopen PowerShell" -ForegroundColor Yellow
    Write-Host "  4. Run this script again" -ForegroundColor Yellow
    Read-Host "`n  Press Enter to exit and complete Node.js installation"
    exit 1
}

# ── STEP 4: Python dependencies ───────────────────────────────────────────────
Write-Step "STEP 4 - Python dependencies (uv sync)"

Write-Info "This may take 2-5 minutes on first run (downloading YOLOv8, OpenCV, etc.)"
try {
    uv sync
    Write-Ok "All Python packages installed"
} catch {
    Write-Err "uv sync failed: $_"
    Write-Info "Trying fallback: uv pip install -r requirements.txt"
    uv pip install -r requirements.txt
}

# Verify key packages
Write-Info "Verifying packages..."
$verifyResult = uv run python -c @"
pkgs = {'fastapi':'fastapi','ultralytics':'ultralytics','cv2':'opencv-python','sqlalchemy':'sqlalchemy'}
for mod, name in pkgs.items():
    try:
        __import__(mod)
        print(f'  OK  {name}')
    except ImportError:
        print(f'  MISSING  {name}')
"@
Write-Host $verifyResult -ForegroundColor Cyan

# ── STEP 5: Frontend dependencies ─────────────────────────────────────────────
Write-Step "STEP 5 - Frontend dependencies (npm install)"

if (-not (Test-Path "frontend")) {
    Write-Err "frontend\ directory not found. Are you in the golden-hour-ai\ folder?"
    exit 1
}

Write-Info "Installing React, Vite, Leaflet and other packages..."
Push-Location frontend
try {
    npm install --silent
    Write-Ok "Frontend packages installed"
} catch {
    Write-Err "npm install failed: $_"
} finally {
    Pop-Location
}

# ── STEP 6: Check model weights ───────────────────────────────────────────────
Write-Step "STEP 6 - Checking model weights"

if (Test-Path "models\best.pt") {
    $size = [math]::Round((Get-Item "models\best.pt").Length / 1MB, 1)
    Write-Ok "models\best.pt found (${size} MB)"
} else {
    Write-Warn "models\best.pt NOT found!"
    Write-Warn "The accident detector will not work without this file."
    Write-Warn "Place your trained YOLOv8 weights at: models\best.pt"
}

# ── Done! ─────────────────────────────────────────────────────────────────────
Write-Host ""
Write-Host "  =============================================================" -ForegroundColor Green
Write-Host "    SETUP COMPLETE!" -ForegroundColor Green
Write-Host "  =============================================================" -ForegroundColor Green
Write-Host ""
Write-Host "  Next steps:" -ForegroundColor White
Write-Host "  1. Start the BACKEND (open a NEW PowerShell window):" -ForegroundColor Cyan
Write-Host "     cd backend" -ForegroundColor Yellow
Write-Host "     uv run uvicorn app:app --reload --port 8000" -ForegroundColor Yellow
Write-Host ""
Write-Host "  2. Start the FRONTEND (open ANOTHER PowerShell window):" -ForegroundColor Cyan
Write-Host "     cd frontend" -ForegroundColor Yellow
Write-Host "     npm run dev" -ForegroundColor Yellow
Write-Host ""
Write-Host "  3. Open your browser at: http://localhost:5173" -ForegroundColor Cyan
Write-Host ""
Write-Host "  4. Run the detector (from project root):" -ForegroundColor Cyan
Write-Host "     uv run python detector/detect.py testing8.mp4 --camera CAM_KATRAJ --lat 18.4349 --lng 73.8714" -ForegroundColor Yellow
Write-Host ""
Write-Host "  See README.md for full usage instructions." -ForegroundColor Gray
Write-Host ""

Read-Host "  Press Enter to close"
