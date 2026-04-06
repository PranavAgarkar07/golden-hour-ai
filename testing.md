# 🚨 GoldenHour AI — Real-Time Accident Detection & Emergency Dispatch

> **AI-powered emergency response system** that detects road accidents via YOLOv8, instantly dispatches the nearest ambulance, plots the optimal route to the closest hospital, and streams everything live to a real-time command center dashboard.

Built for the **GoldenHour Hackathon — Pune 2026**

---

## 📸 Demo

| Landing Page | Live Command Center |
|---|---|
| Real-time terminal animation | Leaflet map with ambulance, hospital & incident markers |
| YOLOv8 detection showcase | Live KPI bar + WebSocket event stream |

---

## 🗺️ Architecture

```
CCTV / Video File
      │
      ▼
detector/detect.py  (YOLOv8, conf ≥ 0.40)
      │  POST /api/incidents  { confidence, lat, lng, frames }
      ▼
backend/app.py  (FastAPI + SQLite)
  ├── Haversine distance → real ETA calculation
  ├── Severity scoring: low / medium / high / critical
  ├── Nearest idle ambulance dispatch
  ├── Level-1 hospital bed reservation
  └── WebSocket broadcast → ALL connected dashboards
      │
      ▼
frontend/  (React + Vite + Leaflet)
  ├── Live map — ambulance 🚑 / hospital 🏥 / incident ⚠️ SVG icons
  ├── KPI bar — animated live counters
  ├── Dispatcher view — command panel + OSRM street routing
  ├── Driver App — 5-stage mission lifecycle
  ├── Hospital Admin — bed management
  ├── Incident Registry — full history table
  └── Architecture view — API reference
```

---

## 🏗️ Tech Stack

| Layer | Technology |
|---|---|
| Object Detection | YOLOv8 (Ultralytics) |
| Backend | FastAPI + Uvicorn + SQLAlchemy (SQLite) |
| Real-time | WebSockets (native FastAPI) |
| Frontend | React 18 + Vite |
| Maps | Leaflet.js + Google Maps tiles |
| Routing | OSRM Public API (street-level) |
| Distance | Haversine formula |
| Notifications | Twilio SMS (optional) |

---

## ⚡ Quick Start

### Prerequisites
- Python ≥ 3.10 with [`uv`](https://github.com/astral-sh/uv)
- Node.js ≥ 18
- YOLOv8 model weights: `best.pt` in project root

### 1. Clone & install
```bash
git clone <repo-url>
cd golden-hour-ai

# Install Python deps
uv pip install -r requirements.txt

# Install Node deps
cd frontend && npm install && cd ..
```

### 2. Start everything (one command)
```bash
chmod +x start.sh
./start.sh
```

This will:
- Kill any stale processes on ports 8000 / 5173
- Delete and re-seed the database with Pune hospital data
- Start FastAPI backend on `:8000`
- Start Vite dev server on `:5173`

### 3. Open the app
| URL | Page |
|---|---|
| http://localhost:5173 | Landing page |
| http://localhost:5173/dashboard | Live command center |
| http://localhost:8000/docs | Interactive API docs |

---

## 🏥 Pune Hospitals (Seed Data)

Real hospital names and GPS coordinates seeded into the database:

| ID | Hospital | Level | Beds | Lat | Lng |
|---|---|---|---|---|---|
| `H_SASS` | Sassoon General Hospital | Level 1 | 10 | 18.5235 | 73.8567 |
| `H_RUBY` | Ruby Hall Clinic | Level 1 | 6 | 18.5285 | 73.8742 |
| `H_DEEM` | Deenanath Mangeshkar Hospital | Level 1 | 8 | 18.5123 | 73.8293 |
| `H_KEM` | KEM Hospital Pune | Level 2 | 12 | 18.5165 | 73.8553 |

### 🚑 Ambulance Starting Positions

| Unit | Location | Lat | Lng |
|---|---|---|---|
| AMB-01 | Pune Railway Station | 18.5204 | 73.8567 |
| AMB-02 | Koregaon Park | 18.5356 | 73.8702 |
| AMB-03 | Swargate | 18.5082 | 73.8449 |

---

## 🎬 Running the Detector

### Against a real video file
```bash
cd golden-hour-ai

# Basic — random location assigned
uv run python detector/detect.py testing1.mp4

# With real Pune GPS coordinates (recommended for demo)
uv run python detector/detect.py testing1.mp4 \
  --camera CAM_SHIVNAGAR \
  --lat 18.5314 --lng 73.8446

# Continuous loop (monitoring mode)
uv run python detector/detect.py testing1.mp4 --loop
```

### Simulate scenarios (no video needed)
```bash
# Generic Pune scenarios
uv run python detector/detect.py --simulate highway
uv run python detector/detect.py --simulate severe
uv run python detector/detect.py --simulate pedestrian
uv run python detector/detect.py --simulate multi
uv run python detector/detect.py --simulate lowconf
uv run python detector/detect.py --simulate random

# Near a specific Pune hospital (short route on map)
uv run python detector/detect.py --simulate near_sassoon
uv run python detector/detect.py --simulate near_ruby
uv run python detector/detect.py --simulate near_deenanath
uv run python detector/detect.py --simulate near_kem
uv run python detector/detect.py --simulate random_hospital
```

---

## 📍 Pune Test Locations

Use these GPS coordinates with `--lat` and `--lng` when running the detector against a video:

| # | Location | Camera ID | Lat | Lng | Nearest Hospital |
|---|---|---|---|---|---|
| 1 | Chandni Chowk, Kothrud | CAM_CHANDNI | 18.5072 | 73.8188 | Deenanath Mangeshkar |
| 2 | Pune–Mumbai Expressway (Wakad) | CAM_WAKAD | 18.5654 | 73.7981 | Ruby Hall |
| 3 | Shivajinagar Signal | CAM_SHIVNAGAR | 18.5314 | 73.8446 | Sassoon General |
| 4 | Swargate Chowk | CAM_SWARGATE | 18.5063 | 73.8620 | KEM Hospital |
| 5 | Hadapsar Industrial Area | CAM_HADAPSAR | 18.4942 | 73.9260 | KEM Hospital |
| 6 | FC Road / Garware Bridge | CAM_FCROAD | 18.5239 | 73.8452 | Sassoon General |
| 7 | Nagar Road / Wagholi | CAM_NAGARRD | 18.5498 | 73.9312 | Ruby Hall |
| 8 | Katraj Ghat / Satara Road | CAM_KATRAJ | 18.4349 | 73.8714 | KEM Hospital |
| 9 | Viman Nagar / Airport Road | CAM_VIMAN | 18.5679 | 73.9143 | Ruby Hall |
| 10 | Kondhwa Road | CAM_KONDHWA | 18.4834 | 73.8766 | KEM Hospital |
| 11 | Pimpri–Chinchwad | CAM_PIMPRI | 18.6247 | 73.7997 | Ruby Hall |
| 12 | Kharadi Bypass | CAM_KHARADI | 18.5530 | 73.9348 | Ruby Hall |

### Copy-paste commands

```bash
cd detector

# 1. Chandni Chowk
python detect.py ../testing1.mp4 --camera CAM_CHANDNI --lat 18.5072 --lng 73.8188

# 2. Wakad (Pune–Mumbai Expressway)
python detect.py ../testing1.mp4 --camera CAM_WAKAD --lat 18.5654 --lng 73.7981

# 3. Shivajinagar
python detect.py ../testing1.mp4 --camera CAM_SHIVNAGAR --lat 18.5314 --lng 73.8446

# 4. Swargate Chowk
python detect.py ../testing1.mp4 --camera CAM_SWARGATE --lat 18.5063 --lng 73.8620

# 5. Hadapsar
python detect.py ../testing1.mp4 --camera CAM_HADAPSAR --lat 18.4942 --lng 73.9260

# 6. FC Road
python detect.py ../testing1.mp4 --camera CAM_FCROAD --lat 18.5239 --lng 73.8452

# 7. Nagar Road
python detect.py ../testing1.mp4 --camera CAM_NAGARRD --lat 18.5498 --lng 73.9312

# 8. Katraj Ghat
python detect.py ../testing1.mp4 --camera CAM_KATRAJ --lat 18.4349 --lng 73.8714

# 9. Viman Nagar
python detect.py ../testing1.mp4 --camera CAM_VIMAN --lat 18.5679 --lng 73.9143

# 10. Kondhwa
python detect.py ../testing1.mp4 --camera CAM_KONDHWA --lat 18.4834 --lng 73.8766
```

> **💡 Demo tip:** Run locations 3, 4, and 6 back-to-back. They fan out across the city so all 3 ambulances deploy to different hospitals simultaneously — the map looks like a real command centre.

---

## 🌐 API Reference

### REST Endpoints

| Method | Endpoint | Description |
|---|---|---|
| `GET` | `/` | Health check |
| `POST` | `/api/incidents` | Detector reports a detection event |
| `POST` | `/api/simulate` | Trigger a named scenario |
| `GET` | `/api/system-state` | Full fleet + hospital snapshot |
| `GET` | `/api/stats` | KPI aggregates (today) |
| `GET` | `/api/incidents?limit=50` | Incident history |
| `GET` | `/api/incidents/live` | Incidents from last 5 minutes |
| `POST` | `/api/ambulances/{id}/status` | Update ambulance state |
| `POST` | `/api/hospitals/{id}/beds` | Adjust bed count `{"delta": 1}` |
| `POST` | `/api/reset` | Reset all units to initial state |
| `WS` | `/ws/dashboard` | Real-time event stream |

### Quick `curl` tests

```bash
# Trigger a scenario
curl -X POST http://localhost:8000/api/simulate \
  -H "Content-Type: application/json" \
  -d '{"scenario": "near_sassoon"}'

# Get current stats
curl http://localhost:8000/api/stats

# Check system state
curl http://localhost:8000/api/system-state | python3 -m json.tool

# Reset everything
curl -X POST http://localhost:8000/api/reset

# Adjust hospital beds
curl -X POST http://localhost:8000/api/hospitals/H_SASS/beds \
  -H "Content-Type: application/json" \
  -d '{"delta": 2}'
```

### WebSocket Events

| Event | Trigger | Key payload fields |
|---|---|---|
| `PING` | Heartbeat every 15 s | — |
| `SYSTEM_STATE` | On connect + state change | `{incidents, ambulances, hospitals}` |
| `NEW_INCIDENT` | New detection (conf ≥ 0.40) | `{incident, dispatch}` |
| `UPDATE_INCIDENT` | Duplicate in 5-min window | `{id, confidence, severity, frames}` |
| `AMBULANCE_UPDATE` | Status change during mission | `{id, status, lat, lng}` |

---

## 🔴 Severity Scoring

| Severity | Condition | Map marker colour |
|---|---|---|
| `low` | conf < 0.55 AND frames < 3 | Grey |
| `medium` | conf ≥ 0.55 OR frames ≥ 3 | Amber |
| `high` | conf ≥ 0.75 OR frames ≥ 8 | Red |
| `critical` | conf ≥ 0.90 OR frames ≥ 15 | Pulsing bright red |

---

## 🖥️ Dashboard Views

### 📍 Dispatcher (default)
- Live map with SVG markers: 🚑 ambulance · 🏥 hospital · ⚠️ incident
- OSRM street routing: red route (AMB → incident) + blue route (incident → hospital)
- Scenario simulator dropdown with 10 Pune-specific scenarios
- Last dispatch card with ETAs
- Event log with colour-coded severity

### 🚑 Driver App
- Mobile phone frame (375 px)
- 5-stage mission: **Dispatched → En-route → On-scene → Transporting → Complete**
- Credits counter (150 CR per mission)

### 🏥 Hospital Admin
- Live capacity fill bars per hospital
- `−` / `+` bed buttons → updates backend instantly
- Status badge: OPEN · BUSY · FULL

### 📋 Incident Registry
- Full sortable table of all incidents
- Severity badge · confidence % · frame count · status

### ⚙️ Architecture
- System topology diagram
- Full API reference table

---

## 🗂️ Project Structure

```
golden-hour-ai/
├── backend/
│   ├── app.py          # FastAPI application, all endpoints + WebSocket
│   ├── models.py       # SQLAlchemy models (Incident, Ambulance, Hospital)
│   ├── alerts.py       # Twilio SMS alert wrapper
│   └── tasks.py        # Background task helpers
├── detector/
│   └── detect.py       # YOLOv8 detector + CLI simulator + POST to API
├── frontend/
│   ├── src/
│   │   ├── App.jsx         # Router (/ → Landing, /dashboard → Dashboard)
│   │   ├── LandingPage.jsx # Landing page with terminal animation
│   │   ├── Dashboard.jsx   # Full command centre (all views)
│   │   └── index.css       # Design system (tokens + components)
│   ├── index.html
│   └── vite.config.js  # Dev-server proxy: /api + /ws → :8000
├── requirements.txt    # Python dependencies
├── start.sh            # One-shot startup script
└── README.md
```

---

## 🛑 Stopping the System

```bash
# Stop everything
fuser -k 8000/tcp 5173/tcp

# Or just Ctrl+C in the start.sh terminal
```

---

## 🔧 Troubleshooting

| Problem | Fix |
|---|---|
| `[Errno 98] Address already in use` | `fuser -k 8000/tcp` |
| Vite shows `EPIPE` errors | Harmless — backend WebSocket reconnects automatically |
| Map shows wrong city | Delete `backend/golden_hour.db` and restart |
| `best.pt` not found | Ensure the YOLOv8 weights file is in the project root |
| Detection not posting | Make sure backend is running on `:8000` before starting detector |
| `detect.py` not found | Run from project root: `python detector/detect.py ...` |

---

## 📦 Dependencies

```txt
# Python
fastapi, uvicorn[standard], sqlalchemy, pydantic
ultralytics, opencv-python, numpy, pillow
requests, websockets, python-dotenv, twilio

# Node
react, react-dom, react-router-dom
leaflet, vite, @vitejs/plugin-react
```

---

## 👥 Team

Built at **GoldenHour Hackathon — Pune 2026**

> *"Every second matters. GoldenHour AI makes sure none are wasted."*
