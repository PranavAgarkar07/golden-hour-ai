"""
GoldenHour AI — FastAPI Backend
Full production-grade API with:
  - Real Haversine distance + ETA calculation
  - Multi-scenario simulation (highway, severe, pedestrian, multi)
  - WebSocket broadcast with heartbeat
  - KPI aggregation endpoint
  - Robust incident deduplication
  - Ambulance position simulation
"""

import os, asyncio, random, math
from datetime import datetime, timedelta
from typing import Optional

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from models import Base, Incident, Ambulance, Hospital
from alerts import send_sms_alert

# ── App + DB ────────────────────────────────────────────────────────────────
app = FastAPI(title="GoldenHour AI", version="2.0.0")

DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./golden_hour.db")

if DATABASE_URL.startswith("sqlite"):
    # SQLite + NullPool: no connection pool — each request gets its own
    # connection, preventing pool exhaustion from long-running async tasks.
    from sqlalchemy.pool import NullPool
    engine = create_engine(
        DATABASE_URL,
        connect_args={"check_same_thread": False},
        poolclass=NullPool,
    )
else:
    engine = create_engine(DATABASE_URL)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base.metadata.create_all(bind=engine)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], allow_methods=["*"], allow_headers=["*"],
)

# ── WebSocket Hub ────────────────────────────────────────────────────────────
class ConnectionManager:
    def __init__(self):
        self.active: list[WebSocket] = []

    async def connect(self, ws: WebSocket):
        await ws.accept()
        self.active.append(ws)

    def disconnect(self, ws: WebSocket):
        self.active = [c for c in self.active if c is not ws]

    async def broadcast(self, data: dict):
        dead = []
        for ws in self.active:
            try:
                await ws.send_json(data)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(ws)

manager = ConnectionManager()

@app.websocket("/ws/dashboard")
async def ws_endpoint(websocket: WebSocket):
    await manager.connect(websocket)
    # Send current state on connect
    await websocket.send_json({"type": "SYSTEM_STATE", "data": _get_state()})
    try:
        while True:
            # Heartbeat every 15 s keeps Nginx/proxies from killing idle connections
            try:
                await asyncio.wait_for(websocket.receive_text(), timeout=15)
            except asyncio.TimeoutError:
                await websocket.send_json({"type": "PING"})
    except (WebSocketDisconnect, Exception):
        manager.disconnect(websocket)

# ── Seed Data — Pune, India ─────────────────────────────────────────────────
# Real hospital names and approximate GPS coordinates in Pune
SEED_HOSPITALS = [
    dict(
        id="H_SASS", name="Sassoon General Hospital",
        lat=18.5235, lng=73.8567,
        total_beds=10, beds_available=9, level=1,
    ),
    dict(
        id="H_RUBY", name="Ruby Hall Clinic",
        lat=18.5285, lng=73.8742,
        total_beds=6, beds_available=6, level=1,
    ),
    dict(
        id="H_DEEM", name="Deenanath Mangeshkar Hospital",
        lat=18.5123, lng=73.8293,
        total_beds=8, beds_available=7, level=1,
    ),
    dict(
        id="H_KEM", name="KEM Hospital Pune",
        lat=18.5165, lng=73.8553,
        total_beds=12, beds_available=10, level=2,
    ),
]
# Ambulances stationed at key Pune intersections
SEED_AMBULANCES = [
    dict(id="AMB-01", lat=18.5204, lng=73.8567, status="Idle", speed_kmh=60.0),  # Pune Station
    dict(id="AMB-02", lat=18.5356, lng=73.8702, status="Idle", speed_kmh=60.0),  # Koregaon Park
    dict(id="AMB-03", lat=18.5082, lng=73.8449, status="Idle", speed_kmh=60.0),  # Swargate area
]


def seed_data():
    db = SessionLocal()
    if db.query(Hospital).count() == 0:
        db.add_all([Hospital(**h) for h in SEED_HOSPITALS])
    if db.query(Ambulance).count() == 0:
        db.add_all([Ambulance(**a) for a in SEED_AMBULANCES])
    db.commit()
    db.close()

seed_data()

# ── Utilities ────────────────────────────────────────────────────────────────
def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in kilometres."""
    R = 6371.0
    φ1, φ2 = math.radians(lat1), math.radians(lat2)
    dφ = math.radians(lat2 - lat1)
    dλ = math.radians(lng2 - lng1)
    a  = math.sin(dφ/2)**2 + math.cos(φ1) * math.cos(φ2) * math.sin(dλ/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))

def eta_minutes(lat1, lng1, lat2, lng2, speed_kmh=60.0) -> float:
    d = haversine_km(lat1, lng1, lat2, lng2)
    return round((d / speed_kmh) * 60, 1)

def classify_severity(confidence: float, frames: int = 1) -> str:
    if confidence >= 0.90 or frames >= 15: return "critical"
    if confidence >= 0.75 or frames >= 8:  return "high"
    if confidence >= 0.55 or frames >= 3:  return "medium"
    return "low"

def _get_state() -> dict:
    db = SessionLocal()
    incidents  = db.query(Incident).order_by(Incident.timestamp.desc()).limit(20).all()
    ambulances = db.query(Ambulance).all()
    hospitals  = db.query(Hospital).all()
    db.close()
    return {
        "incidents": [_inc_dict(i) for i in incidents],
        "ambulances": [_amb_dict(a) for a in ambulances],
        "hospitals":  [_hosp_dict(h) for h in hospitals],
    }

def _inc_dict(i: Incident) -> dict:
    return {
        "id": i.id, "timestamp": i.timestamp.isoformat(),
        "confidence": i.confidence, "status": i.status,
        "severity": i.severity or "medium",
        "lat": i.location_lat, "lng": i.location_lng,
        "frames": i.frames_detected or 1,
        "eta_minutes": i.eta_minutes,
        "camera_id": i.camera_id,
        "scenario": i.scenario_type,
        "has_frame": bool(i.frame_b64),
        "frame_url": f"/api/incidents/{i.id}/frame" if i.frame_b64 else None,
    }

def _amb_dict(a: Ambulance) -> dict:
    return {
        "id": a.id, "lat": a.lat, "lng": a.lng,
        "status": a.status,
        "incident_id": a.assigned_incident_id,
        "hospital_id": a.assigned_hospital_id,
        "speed_kmh": a.speed_kmh or 60.0,
    }

def _hosp_dict(h: Hospital) -> dict:
    return {
        "id": h.id, "name": h.name,
        "lat": h.lat, "lng": h.lng,
        "beds": h.beds_available, "total": h.total_beds,
        "level": h.level or 1,
        "pct_full": round((1 - h.beds_available / max(h.total_beds, 1)) * 100),
    }

# ── Simulation: ambulance moves through mission lifecycle ────────────────────
async def run_mission(incident_id: str, amb_id: str, hosp_id: str,
                      eta_to_scene: float, eta_to_hosp: float):
    """
    Drives an ambulance through: En-route → On-scene → Transporting → Idle
    Using real ETA values computed from Haversine. Broadcasts each state change.
    """
    db = SessionLocal()
    try:
        amb  = db.query(Ambulance).filter(Ambulance.id == amb_id).first()
        hosp = db.query(Hospital).filter(Hospital.id == hosp_id).first()
        inc  = db.query(Incident).filter(Incident.id == incident_id).first()

        # 1. En-route → scene  (cap at 60s for demo)
        await asyncio.sleep(min(eta_to_scene * 60, 60))
        if amb:
            amb.status = "On-scene"
            if inc:  amb.lat, amb.lng = inc.location_lat, inc.location_lng
            db.commit()
            await manager.broadcast({"type": "AMBULANCE_UPDATE", "data": _amb_dict(amb)})

        # 2. On-scene triage (5-15s)
        await asyncio.sleep(random.uniform(5, 15))
        if amb:
            amb.status = "Transporting"
            db.commit()
            await manager.broadcast({"type": "AMBULANCE_UPDATE", "data": _amb_dict(amb)})

        # 3. Transporting → hospital
        await asyncio.sleep(min(eta_to_hosp * 60, 60))
        if amb:
            amb.status = "Idle"
            amb.assigned_incident_id = None
            amb.assigned_hospital_id = None
            if hosp: amb.lat, amb.lng = hosp.lat, hosp.lng
            db.commit()
            await manager.broadcast({"type": "AMBULANCE_UPDATE", "data": _amb_dict(amb)})
            await manager.broadcast({"type": "SYSTEM_STATE",  "data": _get_state()})
    finally:
        db.close()

# ── Incident POST (from detector) ────────────────────────────────────────────

MERGE_WINDOW_S = 300   # 5 min — detections within this window merge into one incident

class IncidentPayload(BaseModel):
    confidence: float = 0.0
    lat: Optional[float] = None
    lng: Optional[float] = None
    frames_detected: Optional[int] = 1
    camera_id: Optional[str] = None
    scenario_type: Optional[str] = None
    frame_b64: Optional[str] = None    # base64-encoded JPEG of the detection frame

LAT_CENTER, LNG_CENTER = 18.5204, 73.8567   # Pune, India — Pune Railway Station

@app.post("/api/incidents")
async def create_or_update_incident(data: IncidentPayload):
    confidence = max(0.0, min(1.0, data.confidence))
    now = datetime.utcnow()
    db  = SessionLocal()

    # Try to merge with recent incident (same camera within window)
    q = db.query(Incident).filter(Incident.timestamp >= now - timedelta(seconds=MERGE_WINDOW_S))
    if data.camera_id:
        q = q.filter(Incident.camera_id == data.camera_id)
    recent = q.order_by(Incident.timestamp.desc()).first()

    if recent:
        # Update: take max confidence, increment frames
        recent.confidence    = max(recent.confidence or 0.0, confidence)
        recent.frames_detected = (recent.frames_detected or 1) + (data.frames_detected or 1)
        recent.severity      = classify_severity(recent.confidence, recent.frames_detected)
        recent.status        = "confirmed" if recent.confidence >= 0.75 else "detected"
        db.commit()
        await manager.broadcast({"type": "UPDATE_INCIDENT", "data": _inc_dict(recent)})
        db.close()
        return {"incident_id": recent.id, "action": "updated"}

    # New incident
    lat = data.lat or (LAT_CENTER + (random.random() - 0.5) * 0.06)
    lng = data.lng or (LNG_CENTER + (random.random() - 0.5) * 0.06)
    frames   = data.frames_detected or 1
    severity = classify_severity(confidence, frames)
    status   = "confirmed" if confidence >= 0.75 else "detected"
    inc_id   = f"INC_{int(now.timestamp())}"

    new_inc  = Incident(
        id=inc_id, confidence=confidence, status=status,
        severity=severity, location_lat=lat, location_lng=lng,
        frames_detected=frames, camera_id=data.camera_id,
        scenario_type=data.scenario_type,
        frame_b64=data.frame_b64,
    )
    db.add(new_inc)
    db.commit()

    # Find best ambulance (nearest Idle)
    idle_ambs = db.query(Ambulance).filter(Ambulance.status == "Idle").all()
    idle_ambs.sort(key=lambda a: haversine_km(a.lat, a.lng, lat, lng))
    best_amb = idle_ambs[0] if idle_ambs else None

    # Find best hospital: nearest Level-1 with available beds; fallback any
    avail = db.query(Hospital).filter(Hospital.beds_available > 0).all()
    avail_l1 = [h for h in avail if (h.level or 1) == 1]
    pool = avail_l1 if avail_l1 else avail
    pool.sort(key=lambda h: haversine_km(h.lat, h.lng, lat, lng))
    best_hosp = pool[0] if pool else None

    eta_scene = eta_hosp = None
    if best_amb:
        eta_scene = eta_minutes(best_amb.lat, best_amb.lng, lat, lng, best_amb.speed_kmh or 60)
        best_amb.status               = "En-route"
        best_amb.assigned_incident_id = inc_id
        best_amb.assigned_hospital_id = best_hosp.id if best_hosp else None
        new_inc.eta_minutes           = eta_scene

    if best_hosp:
        eta_hosp = eta_minutes(lat, lng, best_hosp.lat, best_hosp.lng)
        best_hosp.beds_available = max(0, best_hosp.beds_available - 1)

    db.commit()

    # Fire-and-forget mission simulation
    if best_amb and best_hosp:
        asyncio.create_task(run_mission(
            inc_id, best_amb.id, best_hosp.id,
            eta_scene or 4.0, eta_hosp or 4.0,
        ))

    send_sms_alert(inc_id)

    payload = {
        "incident": _inc_dict(new_inc),
        "dispatch": {
            "ambulance_id":  best_amb.id   if best_amb  else None,
            "ambulance_lat": best_amb.lat  if best_amb  else None,
            "ambulance_lng": best_amb.lng  if best_amb  else None,
            "hospital_id":   best_hosp.id  if best_hosp else None,
            "hospital_lat":  best_hosp.lat if best_hosp else None,
            "hospital_lng":  best_hosp.lng if best_hosp else None,
            "hospital_name": best_hosp.name if best_hosp else None,
            "eta_scene":     eta_scene,
            "eta_hospital":  eta_hosp,
        }
    }
    await manager.broadcast({"type": "NEW_INCIDENT", "data": payload})
    db.close()
    return {"incident_id": inc_id, "action": "created", "eta_scene": eta_scene}

# ── Simulate endpoint ────────────────────────────────────────────────────────

# Real Pune hospital coordinates:
#   H_SASS  Sassoon General Hospital       : 18.5235, 73.8567
#   H_RUBY  Ruby Hall Clinic               : 18.5285, 73.8742
#   H_DEEM  Deenanath Mangeshkar Hospital  : 18.5123, 73.8293
#   H_KEM   KEM Hospital Pune             : 18.5165, 73.8553
# Ambulance start positions:
#   AMB-01: 18.5204, 73.8567  (Pune Station)
#   AMB-02: 18.5356, 73.8702  (Koregaon Park)
#   AMB-03: 18.5082, 73.8449  (Swargate)

SCENARIO_PRESETS = {
    # ── Generic scenarios offset from Pune Railway Station ───────────────────
    "highway": {
        # Pune–Mumbai Expressway junction area (Wakad/Pimpri approach)
        "confidence": 0.94, "frames_detected": 12,
        "offset_lat":  0.045, "offset_lng": -0.060,
        "scenario_type": "highway",
        "label": "Highway — Pune–Mumbai Expressway",
    },
    "severe": {
        # Shivajinagar major intersection
        "confidence": 0.97, "frames_detected": 20,
        "offset_lat":  0.020, "offset_lng":  0.005,
        "scenario_type": "multi",
        "label": "Severe — Shivajinagar Intersection",
    },
    "pedestrian": {
        # Deccan Gymkhana / FC Road (busy pedestrian zone)
        "confidence": 0.72, "frames_detected": 5,
        "offset_lat":  0.010, "offset_lng": -0.018,
        "scenario_type": "pedestrian",
        "label": "Pedestrian — FC Road / Deccan",
    },
    "multi": {
        # Hadapsar industrial area (multi-vehicle pile-up)
        "confidence": 0.96, "frames_detected": 18,
        "offset_lat": -0.030, "offset_lng":  0.065,
        "scenario_type": "multi",
        "label": "Multi-Vehicle — Hadapsar",
    },
    "lowconf": {
        # Viman Nagar (low-confidence CCTV detection)
        "confidence": 0.45, "frames_detected": 2,
        "offset_lat":  0.015, "offset_lng":  0.040,
        "scenario_type": "highway",
        "label": "Low-Confidence — Viman Nagar CCTV",
    },
    # ── Hospital-targeted: incident placed ~300 m from each hospital ─────────
    "near_sassoon": {
        "confidence": 0.94, "frames_detected": 14,
        # ~300 m north of Sassoon General Hospital
        "abs_lat": 18.5262, "abs_lng": 73.8572,
        "scenario_type": "highway",
        "label": "Near Sassoon General Hospital",
    },
    "near_ruby": {
        "confidence": 0.91, "frames_detected": 11,
        # ~300 m south of Ruby Hall Clinic (Pune Camp)
        "abs_lat": 18.5258, "abs_lng": 73.8748,
        "scenario_type": "pedestrian",
        "label": "Near Ruby Hall Clinic",
    },
    "near_deenanath": {
        "confidence": 0.97, "frames_detected": 19,
        # ~300 m east of Deenanath Mangeshkar Hospital
        "abs_lat": 18.5127, "abs_lng": 73.8325,
        "scenario_type": "multi",
        "label": "Near Deenanath Mangeshkar Hospital",
    },
    "near_kem": {
        "confidence": 0.88, "frames_detected": 9,
        # ~300 m north of KEM Hospital Rasta Peth
        "abs_lat": 18.5192, "abs_lng": 73.8558,
        "scenario_type": "pedestrian",
        "label": "Near KEM Hospital Pune",
    },
}



class SimulatePayload(BaseModel):
    scenario: str = "highway"   # any key in SCENARIO_PRESETS | random | random_hospital

@app.post("/api/simulate")
async def simulate_incident(payload: SimulatePayload = SimulatePayload()):
    scenario = payload.scenario

    if scenario == "random":
        scenario = random.choice([k for k in SCENARIO_PRESETS if "abs_lat" not in SCENARIO_PRESETS[k]])
    elif scenario == "random_hospital":
        hospital_keys = [k for k in SCENARIO_PRESETS if "abs_lat" in SCENARIO_PRESETS[k]]
        scenario = random.choice(hospital_keys)

    preset = SCENARIO_PRESETS.get(scenario, SCENARIO_PRESETS["highway"])

    # Absolute coordinates take priority over offsets
    if "abs_lat" in preset:
        lat = preset["abs_lat"] + (random.random() - 0.5) * 0.002   # ± ~110 m jitter
        lng = preset["abs_lng"] + (random.random() - 0.5) * 0.002
    else:
        lat = LAT_CENTER + preset["offset_lat"] + (random.random() - 0.5) * 0.01
        lng = LNG_CENTER + preset["offset_lng"] + (random.random() - 0.5) * 0.01

    result = await create_or_update_incident(IncidentPayload(
        confidence=preset["confidence"],
        lat=lat, lng=lng,
        frames_detected=preset["frames_detected"],
        camera_id=f"CAM_{scenario.upper()[:6]}",
        scenario_type=preset["scenario_type"],
    ))
    return {
        **result,
        "scenario": scenario,
        "label": preset.get("label", scenario),
        "lat": lat, "lng": lng,
    }

# ── Other endpoints ──────────────────────────────────────────────────────────

@app.post("/api/ambulances/{amb_id}/status")
async def update_ambulance_status(amb_id: str, data: dict):
    db = SessionLocal()
    amb = db.query(Ambulance).filter(Ambulance.id == amb_id).first()
    if not amb:
        db.close(); raise HTTPException(404, "Ambulance not found")

    new_status = data.get("status", "Idle")
    amb.status = new_status
    if new_status == "Idle":
        if amb.assigned_hospital_id:
            hosp = db.query(Hospital).filter(Hospital.id == amb.assigned_hospital_id).first()
            if hosp: hosp.beds_available = min(hosp.total_beds, hosp.beds_available + 1)
        amb.assigned_incident_id = None
        amb.assigned_hospital_id = None
    db.commit()
    await manager.broadcast({"type": "SYSTEM_STATE", "data": _get_state()})
    db.close()
    return {"status": "ok", "ambulance_id": amb_id, "new_status": new_status}

@app.post("/api/hospitals/{hosp_id}/beds")
async def update_hospital_beds(hosp_id: str, data: dict):
    db = SessionLocal()
    hosp = db.query(Hospital).filter(Hospital.id == hosp_id).first()
    if not hosp:
        db.close(); raise HTTPException(404, "Hospital not found")
    delta = int(data.get("delta", 0))
    hosp.beds_available = max(0, min(hosp.total_beds, hosp.beds_available + delta))
    db.commit()
    await manager.broadcast({"type": "SYSTEM_STATE", "data": _get_state()})
    db.close()
    return {"status": "ok", "beds_available": hosp.beds_available}

@app.get("/api/system-state")
async def get_system_state():
    return _get_state()

@app.get("/api/incidents")
async def get_incidents(limit: int = 50):
    db = SessionLocal()
    rows = db.query(Incident).order_by(Incident.timestamp.desc()).limit(limit).all()
    db.close()
    return [_inc_dict(i) for i in rows]

@app.get("/api/incidents/live")
async def get_live_incidents():
    """Incidents in the last 5 minutes."""
    cutoff = datetime.utcnow() - timedelta(minutes=5)
    db = SessionLocal()
    rows = db.query(Incident).filter(Incident.timestamp >= cutoff).order_by(Incident.timestamp.desc()).all()
    db.close()
    return [_inc_dict(i) for i in rows]

@app.get("/api/incidents/{inc_id}/frame")
async def get_incident_frame(inc_id: str):
    """Return the stored accident frame as a JPEG image."""
    import base64
    from fastapi.responses import Response
    db = SessionLocal()
    inc = db.query(Incident).filter(Incident.id == inc_id).first()
    db.close()
    if not inc or not inc.frame_b64:
        raise HTTPException(404, "No frame available for this incident")
    try:
        img_bytes = base64.b64decode(inc.frame_b64)
        return Response(content=img_bytes, media_type="image/jpeg")
    except Exception:
        raise HTTPException(500, "Failed to decode frame")


@app.get("/api/stats")
async def get_stats():
    """KPI aggregates for the dashboard header bar."""
    today = datetime.utcnow().replace(hour=0, minute=0, second=0, microsecond=0)
    db    = SessionLocal()

    total_today    = db.query(Incident).filter(Incident.timestamp >= today).count()
    confirmed_today= db.query(Incident).filter(Incident.timestamp >= today, Incident.status == "confirmed").count()
    critical_today = db.query(Incident).filter(Incident.timestamp >= today, Incident.severity == "critical").count()

    deployed = db.query(Ambulance).filter(Ambulance.status != "Idle").count()
    idle     = db.query(Ambulance).filter(Ambulance.status == "Idle").count()

    beds_free = sum(h.beds_available for h in db.query(Hospital).all())
    beds_total= sum(h.total_beds     for h in db.query(Hospital).all())

    recent_etas = [i.eta_minutes for i in
                   db.query(Incident).filter(Incident.eta_minutes != None,
                                             Incident.timestamp >= today).all()]
    avg_eta = round(sum(recent_etas) / len(recent_etas), 1) if recent_etas else None

    db.close()
    return {
        "incidents_today":  total_today,
        "confirmed_today":  confirmed_today,
        "critical_today":   critical_today,
        "ambulances_deployed": deployed,
        "ambulances_idle":     idle,
        "beds_free":  int(beds_free),
        "beds_total": int(beds_total),
        "avg_eta_minutes": avg_eta,
    }

@app.post("/api/reset")
async def reset_system():
    """Reset all ambulances to Idle, restore all hospital beds. For testing."""
    db = SessionLocal()
    for amb in db.query(Ambulance).all():
        seed = next((s for s in SEED_AMBULANCES if s["id"] == amb.id), None)
        if seed:
            amb.lat, amb.lng = seed["lat"], seed["lng"]
        amb.status = "Idle"
        amb.assigned_incident_id = None
        amb.assigned_hospital_id = None
    for hosp in db.query(Hospital).all():
        seed = next((s for s in SEED_HOSPITALS if s["id"] == hosp.id), None)
        if seed:
            hosp.beds_available = seed["beds_available"]
    db.commit()
    await manager.broadcast({"type": "SYSTEM_STATE", "data": _get_state()})
    db.close()
    return {"status": "reset_ok"}

@app.get("/")
async def root():
    return {"status": "GoldenHour AI v2.0 online", "docs": "/docs"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)
