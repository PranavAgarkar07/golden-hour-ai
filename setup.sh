#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════════════════════
#  GoldenHour AI — Automated Setup Script (Linux & macOS)
#  Run: bash setup.sh
# ═══════════════════════════════════════════════════════════════════════════════

set -e  # Exit immediately on any error

# ── Colors ────────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
BLUE='\033[0;34m'; CYAN='\033[0;36m'; BOLD='\033[1m'; RESET='\033[0m'

ok()   { echo -e "${GREEN}  ✓  $1${RESET}"; }
info() { echo -e "${CYAN}  →  $1${RESET}"; }
warn() { echo -e "${YELLOW}  ⚠  $1${RESET}"; }
err()  { echo -e "${RED}  ✗  $1${RESET}"; }
step() { echo -e "\n${BOLD}${BLUE}━━━  $1  ━━━${RESET}"; }

# ── Banner ────────────────────────────────────────────────────────────────────
echo -e "${BOLD}${RED}"
echo "   ██████╗  ██████╗ ██╗     ██████╗ ███████╗███╗  ██╗██╗  ██╗ ██████╗ ██╗   ██╗██████╗  "
echo "  ██╔════╝ ██╔═══██╗██║     ██╔══██╗██╔════╝████╗ ██║██║  ██║██╔═══██╗██║   ██║██╔══██╗ "
echo "  ██║  ███╗██║   ██║██║     ██║  ██║█████╗  ██╔██╗██║███████║██║   ██║██║   ██║██████╔╝ "
echo "  ██║   ██║██║   ██║██║     ██║  ██║██╔══╝  ██║╚████║██╔══██║██║   ██║██║   ██║██╔══██╗ "
echo "  ╚██████╔╝╚██████╔╝███████╗██████╔╝███████╗██║ ╚███║██║  ██║╚██████╔╝╚██████╔╝██║  ██║"
echo "   ╚═════╝  ╚═════╝ ╚══════╝╚═════╝ ╚══════╝╚═╝  ╚══╝╚═╝  ╚═╝ ╚═════╝  ╚═════╝ ╚═╝  ╚═╝"
echo -e "${RESET}"
echo -e "${BOLD}  AI-Powered Emergency Response System — Automated Setup${RESET}"
echo -e "  ${CYAN}Linux / macOS${RESET}\n"

# ── Detect OS  ────────────────────────────────────────────────────────────────
OS="unknown"
if [[ "$OSTYPE" == "linux-gnu"* ]]; then
    OS="linux"
    # Detect distro
    if command -v apt-get &>/dev/null; then DISTRO="debian"
    elif command -v dnf &>/dev/null;   then DISTRO="fedora"
    elif command -v pacman &>/dev/null; then DISTRO="arch"
    else DISTRO="unknown"; fi
elif [[ "$OSTYPE" == "darwin"* ]]; then
    OS="macos"
fi
ok "Detected OS: $OS"

# ── STEP 1: Python 3.11+ ──────────────────────────────────────────────────────
step "STEP 1 — Python 3.11+"

PYTHON_CMD=""
for cmd in python3.12 python3.11 python3; do
    if command -v "$cmd" &>/dev/null; then
        VER=$("$cmd" --version 2>&1 | awk '{print $2}')
        MAJOR=$(echo "$VER" | cut -d. -f1)
        MINOR=$(echo "$VER" | cut -d. -f2)
        if [[ "$MAJOR" -ge 3 && "$MINOR" -ge 11 ]]; then
            PYTHON_CMD="$cmd"
            ok "Python $VER found at: $(command -v $cmd)"
            break
        fi
    fi
done

if [[ -z "$PYTHON_CMD" ]]; then
    warn "Python 3.11+ not found. Installing..."
    if [[ "$OS" == "linux" && "$DISTRO" == "debian" ]]; then
        sudo apt-get update -qq
        sudo apt-get install -y python3.11 python3.11-venv python3-pip python3.11-dev
        PYTHON_CMD="python3.11"
    elif [[ "$OS" == "linux" && "$DISTRO" == "fedora" ]]; then
        sudo dnf install -y python3.11 python3.11-devel
        PYTHON_CMD="python3.11"
    elif [[ "$OS" == "macos" ]]; then
        if ! command -v brew &>/dev/null; then
            info "Installing Homebrew first..."
            /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
        fi
        brew install python@3.11
        PYTHON_CMD="python3.11"
    else
        err "Cannot auto-install Python on this system."
        err "Please install Python 3.11+ manually from: https://python.org"
        exit 1
    fi
    ok "Python installed: $($PYTHON_CMD --version)"
fi

# ── STEP 2: uv ────────────────────────────────────────────────────────────────
step "STEP 2 — uv (Python package manager)"

if ! command -v uv &>/dev/null; then
    info "Installing uv..."
    curl -LsSf https://astral.sh/uv/install.sh | sh
    # Add uv to PATH for this session
    export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"
    if ! command -v uv &>/dev/null; then
        source "$HOME/.bashrc" 2>/dev/null || source "$HOME/.zshrc" 2>/dev/null || true
        export PATH="$HOME/.local/bin:$PATH"
    fi
fi

if command -v uv &>/dev/null; then
    ok "uv $(uv --version) found"
else
    err "uv installation failed. Try manually: curl -LsSf https://astral.sh/uv/install.sh | sh"
    exit 1
fi

# ── STEP 3: Node.js 18+ ───────────────────────────────────────────────────────
step "STEP 3 — Node.js 18+"

NODE_OK=false
if command -v node &>/dev/null; then
    NODE_VER=$(node --version | sed 's/v//')
    NODE_MAJOR=$(echo "$NODE_VER" | cut -d. -f1)
    if [[ "$NODE_MAJOR" -ge 18 ]]; then
        ok "Node.js v$NODE_VER found"
        NODE_OK=true
    else
        warn "Node.js v$NODE_VER is too old (need 18+). Will install via nvm..."
    fi
fi

if [[ "$NODE_OK" == "false" ]]; then
    info "Installing nvm (Node Version Manager)..."
    export NVM_DIR="$HOME/.nvm"
    curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash

    # Load nvm for this session
    [ -s "$NVM_DIR/nvm.sh" ] && \. "$NVM_DIR/nvm.sh"

    info "Installing Node.js 20 LTS..."
    nvm install 20
    nvm use 20
    nvm alias default 20

    ok "Node.js $(node --version) installed"
    ok "npm $(npm --version) installed"
fi

# ── STEP 4: Python dependencies ───────────────────────────────────────────────
step "STEP 4 — Python dependencies (uv sync)"

info "This may take 2–5 minutes on first run (downloading YOLOv8, OpenCV, etc.)"
uv sync
ok "All Python packages installed"

# Verify key packages
uv run python -c "
import sys
pkgs = {'fastapi': 'fastapi', 'ultralytics': 'ultralytics', 'cv2': 'opencv-python', 'sqlalchemy': 'sqlalchemy'}
all_ok = True
for mod, name in pkgs.items():
    try:
        __import__(mod)
        print(f'  ✓  {name}')
    except ImportError:
        print(f'  ✗  {name} — MISSING')
        all_ok = False
sys.exit(0 if all_ok else 1)
"

# ── STEP 5: Frontend (Node) dependencies ──────────────────────────────────────
step "STEP 5 — Frontend dependencies (npm install)"

if [[ ! -d "frontend" ]]; then
    err "frontend/ directory not found. Are you in the golden-hour-ai/ folder?"
    exit 1
fi

info "Installing React, Vite, Leaflet and other packages..."
(cd frontend && npm install --silent)
ok "Frontend packages installed"

# ── STEP 6: Check model weights ───────────────────────────────────────────────
step "STEP 6 — Checking model weights"

if [[ -f "models/best.pt" ]]; then
    SIZE=$(du -sh models/best.pt | cut -f1)
    ok "models/best.pt found ($SIZE)"
else
    warn "models/best.pt NOT found!"
    warn "The accident detector will not work without this file."
    warn "Please place your trained YOLOv8 weights at: models/best.pt"
fi

# ── Make start.sh executable ──────────────────────────────────────────────────
chmod +x start.sh 2>/dev/null || true

# ── Done! ─────────────────────────────────────────────────────────────────────
echo -e "\n${GREEN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo -e "${GREEN}${BOLD}  ✓  SETUP COMPLETE!${RESET}"
echo -e "${GREEN}${BOLD}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${RESET}"
echo ""
echo -e "  ${BOLD}Next steps:${RESET}"
echo -e "  ${CYAN}1.${RESET} Start the system:     ${BOLD}./start.sh${RESET}"
echo -e "  ${CYAN}2.${RESET} Open your browser:    ${BOLD}http://localhost:5173${RESET}"
echo -e "  ${CYAN}3.${RESET} Run the detector:     ${BOLD}uv run python detector/detect.py testing8.mp4 --camera CAM_KATRAJ --lat 18.4349 --lng 73.8714${RESET}"
echo ""
echo -e "  ${YELLOW}See README.md for full usage instructions.${RESET}"
echo ""
