<div align="center">

# 🚑 GoldenHour AI
### *AI-Powered Emergency Response System — Pune, India*

[![FastAPI](https://img.shields.io/badge/FastAPI-0.111-009688?logo=fastapi)](https://fastapi.tiangolo.com)
[![React](https://img.shields.io/badge/React-18-61DAFB?logo=react)](https://react.dev)
[![YOLOv8](https://img.shields.io/badge/YOLOv8-Ultralytics-5A67D8)](https://ultralytics.com)
[![Python](https://img.shields.io/badge/Python-3.11+-3776AB?logo=python)](https://python.org)
[![Node.js](https://img.shields.io/badge/Node.js-18+-339933?logo=node.js)](https://nodejs.org)

> **"Every second matters — AI can save lives"**
>
> GoldenHour AI detects road accidents from CCTV footage using YOLOv8,
> instantly dispatches the nearest ambulance, and guides it to the closest
> trauma hospital — all in under 60 seconds.

</div>

---

## 📋 Table of Contents

1. [What This Project Does](#what-this-project-does)
2. [System Requirements](#system-requirements)
3. [Step-by-Step Setup](#step-by-step-setup)
   - [Step 1 — Install Python](#step-1--install-python)
   - [Step 2 — Install uv (Python package manager)](#step-2--install-uv)
   - [Step 3 — Install Node.js](#step-3--install-nodejs)
   - [Step 4 — Clone / Download the Project](#step-4--clone--download-the-project)
   - [Step 5 — Install Python Dependencies](#step-5--install-python-dependencies)
   - [Step 6 — Install Frontend Dependencies](#step-6--install-frontend-dependencies)
   - [Step 7 — Start the System](#step-7--start-the-system)
   - [Step 8 — Run the Accident Detector](#step-8--run-the-accident-detector)
4. [Dashboard Guide](#dashboard-guide)
5. [Troubleshooting](#troubleshooting)
6. [Project Structure](#project-structure)
7. [API Reference](#api-reference)

---

## What This Project Does

```
CCTV Camera / Video File
        │
        ▼  (YOLOv8 detects accident in real-time)
┌───────────────────┐
│  Accident Detector │  → captures evidence frame (JPEG)
└────────┬──────────┘
         │  POST to backend with GPS + confidence
         ▼
┌───────────────────┐
│   FastAPI Backend  │  → scores severity, finds nearest ambulance
│   + WebSocket      │  → reserves hospital bed
└────────┬──────────┘
         │  real-time push
         ▼
┌───────────────────┐
│  React Dashboard  │  → Dispatcher sees live map
│  🎬 Mission Theater│  → animated 6-phase mission visualization
└───────────────────┘
```

---

## System Requirements

| Requirement | Minimum Version | Check Command |
|---|---|---|
| **OS** | Ubuntu 20.04 / macOS 12 / Windows 10 WSL | — |
| **Python** | 3.11 or higher | `python3 --version` |
| **Node.js** | 18 or higher | `node --version` |
| **npm** | 8 or higher | `npm --version` |
| **Git** | any recent | `git --version` |
| **RAM** | 4 GB minimum | — |
| **Internet** | Required (for map tiles) | — |

> **GPU is NOT required.** The YOLOv8 model runs on CPU. A GPU will make detection faster but is optional.

---

## Step-by-Step Setup

### Step 1 — Install Python

**Ubuntu / Debian:**
```bash
sudo apt update
sudo apt install python3.11 python3.11-venv python3-pip -y
```

**macOS (using Homebrew):**
```bash
# Install Homebrew first if you don't have it:
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Then install Python:
brew install python@3.11
```

**Verify it worked:**
```bash
python3 --version
# Expected output: Python 3.11.x  (or higher)
```

---

### Step 2 — Install uv

`uv` is a fast Python package manager used by this project.

**Linux / macOS:**
```bash
curl -LsSf https://astral.sh/uv/install.sh | sh
```

**Then reload your terminal:**
```bash
source ~/.bashrc      # Linux
# or
source ~/.zshrc       # macOS (zsh)
```

**Verify it worked:**
```bash
uv --version
# Expected output: uv 0.x.x
```

> 💡 **Why uv?** It's 10-100x faster than pip and automatically manages virtual environments for you.

---

### Step 3 — Install Node.js

**Option A — Using nvm (recommended):**
```bash
# Install nvm:
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash

# Reload terminal:
source ~/.bashrc

# Install Node.js 20:
nvm install 20
nvm use 20
```

**Option B — Direct download:**

Go to https://nodejs.org and download the **LTS** version.

**Verify it worked:**
```bash
node --version    # Expected: v20.x.x
npm --version     # Expected: 10.x.x
```

---

### Step 4 — Clone / Download the Project

**If you have git:**
```bash
git clone https://github.com/<your-username>/golden-hour-ai.git
cd golden-hour-ai
```

**If you downloaded a ZIP:**
```bash
# Unzip it:
unzip golden-hour-ai.zip
cd golden-hour-ai
```

**Confirm you're in the right folder:**
```bash
ls
# You should see: backend/  detector/  frontend/  models/  start.sh  README.md
```

---

### Step 5 — Install Python Dependencies

```bash
# From inside the golden-hour-ai/ folder:
uv sync
```

This reads `requirements.txt` and installs everything automatically including:
- `fastapi` — web framework
- `ultralytics` — YOLOv8
- `opencv-python` — video processing
- `sqlalchemy` — database
- `websockets` — real-time communication

**Verify it worked:**
```bash
uv run python -c "import fastapi, ultralytics, cv2; print('✓ All packages OK')"
# Expected: ✓ All packages OK
```

> ⚠️ If you see an error about `uv sync`, try instead:
> ```bash
> uv pip install -r requirements.txt
> ```

---

### Step 6 — Install Frontend Dependencies

```bash
cd frontend
npm install
cd ..
```

This installs React, Leaflet maps, Vite, and all other JavaScript packages.
You'll see a `node_modules/` folder appear — this is normal.

**Verify it worked:**
```bash
ls frontend/node_modules | head -5
# You should see folder names like: react  vite  leaflet  etc.
```

---

### Step 7 — Start the System

**The easiest way — one command:**
```bash
chmod +x start.sh    # make it executable (first time only)
./start.sh
```

This will:
1. Kill any processes on ports 8000 and 5173
2. Reset the database
3. Start the FastAPI backend on port **8000**
4. Start the React frontend on port **5173**

**Or manually — if start.sh doesn't work:**

Open **Terminal 1** (Backend):
```bash
cd backend
uv run uvicorn app:app --reload --host 0.0.0.0 --port 8000
```

Open **Terminal 2** (Frontend):
```bash
cd frontend
npm run dev
```

**Check everything is running:**

Open your browser and go to:
- **Frontend Dashboard:** http://localhost:5173
- **Backend API docs:** http://localhost:8000/docs
- **Backend health:** http://localhost:8000/

You should see the GoldenHour AI landing page.

> ✅ If the dashboard shows **"CONNECTED"** in green at the bottom-left of the sidebar, everything is working!

---

### Step 8 — Run the Accident Detector

The detector analyses a video file and sends detections to the backend in real-time.

**Basic usage:**
```bash
# From the project root folder (golden-hour-ai/)
uv run python detector/detect.py testing8.mp4 \
    --camera CAM_KATRAJ \
    --lat 18.4349 \
    --lng 73.8714
```

**What will happen:**
1. The terminal shows frame-by-frame detections
2. The dashboard **automatically switches to 🎬 Live Mission view**
3. You see the 6-phase animation: Detection → Dispatch → En Route → On Scene → Transport → Delivered

**Available test videos:**

| Video File | Camera ID | Location | Coordinates |
|---|---|---|---|
| `testing1.mp4` | `CAM_SHIVNAGAR` | Shivnagar | `--lat 18.5314 --lng 73.8446` |
| `testing2.mp4` | `CAM_DECCAN` | Deccan Gymkhana | `--lat 18.5195 --lng 73.8553` |
| `testing5.mp4` | `CAM_KOTHRUD` | Kothrud | `--lat 18.5074 --lng 73.8077` |
| `testing7.mp4` | `CAM_HADAPSAR` | Hadapsar | `--lat 18.4942 --lng 73.9260` |
| `testing8.mp4` | `CAM_KATRAJ` | Katraj | `--lat 18.4349 --lng 73.8714` |
| `testing9.mp4` | `CAM_WAKAD` | Wakad | `--lat 18.5989 --lng 73.7611` |

**Using loop mode (runs the video continuously for demo):**
```bash
uv run python detector/detect.py testing8.mp4 --camera CAM_KATRAJ --lat 18.4349 --lng 73.8714 --loop
```

**No video? Use the built-in simulation instead:**

From the **Dispatcher** tab in the dashboard, use the dropdown to pick a scenario and click **Simulate Incident**. Or via terminal:
```bash
curl -X POST http://localhost:8000/api/simulate \
  -H "Content-Type: application/json" \
  -d '{"scenario": "highway"}'
```

---

## Dashboard Guide

Open http://localhost:5173 and click **"Launch Dashboard"**.

| Tab | What it shows |
|---|---|
| **🎬 Live Mission** | Auto-activates when an incident occurs. Shows animated 6-phase pipeline with live map |
| **📍 Dispatcher** | Bird's-eye view map, all ambulances, incident log, manual simulation controls |
| **🚑 Driver App** | Mission cards for ambulance crew — what to do next |
| **🏥 Hospital Admin** | Bed management, incoming patient alerts |
| **📋 Incident Registry** | Evidence cards with CCTV frame thumbnails |
| **⚙️ Architecture** | System diagram and full API reference |

### What the 🎬 Live Mission phases look like:

```
Phase 1: 📹 CCTV Detection
  └─ Radar rings animate, camera scans, evidence thumbnail appears

Phase 2: 🤖 AI Dispatch
  └─ Signal waves pulse, ambulance ID and ETA shown

Phase 3: 🚑 En Route
  └─ Ambulance marker moves live along streets on Leaflet map

Phase 4: 🏥 On Scene
  └─ Stretcher animation, ECG heartbeat starts drawing

Phase 5: 💨 Transporting
  └─ Ambulance zooms across screen, road lines scroll

Phase 6: ✅ Delivered
  └─ Checkmark draws itself, colour particle burst 🎉
```

---

## Troubleshooting

### ❌ "Cannot open: testing8.mp4"
**Cause:** You ran the detector from inside the `detector/` folder.
**Fix:** Always run from the project root:
```bash
# ✅ Correct (from golden-hour-ai/ folder):
uv run python detector/detect.py testing8.mp4 ...

# ❌ Wrong (from inside detector/ folder):
cd detector
uv run python detect.py testing8.mp4 ...
```

---

### ❌ "Backend unreachable" / WS shows OFFLINE
**Cause:** The backend is not running.
**Fix:**
```bash
# Kill anything on port 8000 and restart:
fuser -k 8000/tcp
cd backend
uv run uvicorn app:app --reload --port 8000
```

---

### ❌ "Model not found: models/best.pt"
**Cause:** The YOLOv8 model weights file is missing.
**Fix:** Make sure `models/best.pt` exists:
```bash
ls models/
# Expected: best.pt
```
If missing, you need to add your trained weights file there.

---

### ❌ "Port 5173 already in use"
**Fix:**
```bash
fuser -k 5173/tcp
cd frontend
npm run dev
```

---

### ❌ npm install fails
**Fix:** Clear npm cache and retry:
```bash
cd frontend
rm -rf node_modules package-lock.json
npm cache clean --force
npm install
```

---

### ❌ Map not loading (blank grey area)
**Cause:** No internet connection (requires Google Maps tile downloads).
**Fix:** Ensure you have a working internet connection.

---

### ❌ "QueuePool limit reached" in backend logs
This was a known bug — **already fixed** in the current version using `NullPool` for SQLite. If you still see it, restart `./start.sh`.

---

### ❌ Live Mission shows antenna icon (waiting state)
**Cause:** No incident has happened yet.
**Fix:** Either run the detector against a video, or use the Dispatcher tab to simulate an incident.

---

## Project Structure

```
golden-hour-ai/
│
├── 📁 backend/
│   ├── app.py           # Main FastAPI application
│   │                    # - All API routes (/api/incidents, /api/simulate, etc.)
│   │                    # - WebSocket handler (/ws/dashboard)
│   │                    # - Dispatch engine (finds nearest ambulance + hospital)
│   │                    # - Mission lifecycle simulation (En-route → On-scene → Transporting)
│   └── models.py        # Database table definitions (Incident, Ambulance, Hospital)
│
├── 📁 detector/
│   └── detect.py        # YOLOv8 accident detector
│                        # - Loads best.pt model
│                        # - Processes video frame by frame
│                        # - Captures JPEG evidence frame on detection
│                        # - POSTs to backend API with GPS + confidence
│
├── 📁 frontend/
│   └── src/
│       ├── Dashboard.jsx    # Entire command center (all 6 views)
│       │                    # - LiveMap (Leaflet)
│       │                    # - MissionTheater (6-phase animation)
│       │                    # - DispatcherView, DriverView, HospitalView
│       │                    # - IncidentsView (evidence cards)
│       ├── LandingPage.jsx  # Public landing page at /
│       ├── App.jsx          # Router setup
│       └── index.css        # All styles + CSS animations
│
├── 📁 models/
│   └── best.pt          # Trained YOLOv8 model weights (accident detection)
│
├── testing1.mp4         # Sample accident videos for demo/testing
├── testing2.mp4
├── testing5.mp4
├── testing7.mp4
├── testing8.mp4         # ← Best video for demo (CRITICAL detections)
├── testing9.mp4
│
├── start.sh             # One-command launcher (kills ports, resets DB, starts both servers)
├── requirements.txt     # Python dependencies
├── docker-compose.yml   # Docker setup (optional)
├── .gitignore
└── README.md
```

---

## API Reference

| Method | Endpoint | What it does |
|---|---|---|
| `POST` | `/api/incidents` | Detector sends accident (confidence, lat, lng, frame_b64) |
| `POST` | `/api/simulate` | Trigger test scenario: `highway`, `severe`, `pedestrian`, `multi` |
| `GET` | `/api/incidents/{id}/frame` | Get the JPEG evidence photo for an incident |
| `GET` | `/api/system-state` | Get all ambulances, hospitals, recent incidents |
| `GET` | `/api/stats` | Today's KPI numbers |
| `GET` | `/api/incidents` | Incident history (most recent 50) |
| `POST` | `/api/ambulances/{id}/status` | Manually update ambulance status |
| `POST` | `/api/hospitals/{id}/beds` | Adjust available bed count |
| `POST` | `/api/reset` | Reset everything to initial state |
| `WS` | `/ws/dashboard` | Real-time WebSocket event stream |

### WebSocket Events

When something happens, the backend pushes one of these events to all connected dashboards:

| Event Type | When it fires |
|---|---|
| `NEW_INCIDENT` | Accident detected + ambulance dispatched |
| `UPDATE_INCIDENT` | Confidence or severity updated |
| `AMBULANCE_UPDATE` | Ambulance status changes (En-route / On-scene / Transporting / Idle) |
| `SYSTEM_STATE` | Full snapshot refresh |
| `PING` | Keepalive every 15 seconds |

---

## Pune Hospital Data

| Hospital | Beds | Trauma Level | GPS |
|---|---|---|---|
| Sassoon General Hospital | 1,800 | Level 1 | 18.5195°N, 73.8553°E |
| Ruby Hall Clinic | 450 | Level 1 | 18.5314°N, 73.8744°E |
| Deenanath Mangeshkar | 600 | Level 2 | 18.5036°N, 73.8360°E |
| KEM Hospital | 800 | Level 2 | 18.5160°N, 73.8491°E |

---

## Severity Scoring

The system automatically classifies severity based on YOLOv8 confidence + number of frames with detection:

| Severity | Confidence threshold | OR Frames threshold |
|---|---|---|
| 🔴 **CRITICAL** | ≥ 90% | ≥ 15 frames |
| 🟠 **HIGH** | ≥ 75% | ≥ 8 frames |
| 🟡 **MEDIUM** | ≥ 55% | ≥ 3 frames |
| ⚪ **LOW** | < 55% | < 3 frames |

---

<div align="center">

Made with ❤️ for the people of Pune

**GoldenHour AI** · MIT License

*"The golden hour is not a myth — it's a medical fact. GoldenHour AI makes it a reality."*

</div>
