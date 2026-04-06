"""
GoldenHour AI — YOLOv8 Accident Detector
=========================================
Usage:
  python detect.py <video_path>                    # process single video
  python detect.py <video_path> --camera CAM_HWY1  # with camera ID
  python detect.py <video_path> --lat 34.05 --lng -118.24   # with real coords
  python detect.py <video_path> --loop             # loop video (endless monitoring)
  python detect.py 0                               # live webcam
  python detect.py --simulate highway              # scenario simulation (no video needed)
  python detect.py --simulate severe
  python detect.py --simulate random
  python detect.py --test-all                      # run all test scenarios + verify API
"""

import cv2, sys, time, argparse, requests, random, math, json, base64, io
from pathlib import Path
from datetime import datetime

# ── Paths ────────────────────────────────────────────────────────────────────
_SCRIPT_DIR = Path(__file__).resolve().parent
MODEL_PATH  = _SCRIPT_DIR.parent / "models" / "best.pt"
API_BASE    = "http://localhost:8000"

SEVERITY_LABEL = {
    "low": "\033[33m[LOW]\033[0m",
    "medium": "\033[33m[MEDIUM]\033[0m",
    "high": "\033[91m[HIGH]\033[0m",
    "critical": "\033[91;1m[CRITICAL]\033[0m",
}

def classify_severity(confidence: float, frame_count: int) -> str:
    if confidence >= 0.90 or frame_count >= 15: return "critical"
    if confidence >= 0.75 or frame_count >= 8:  return "high"
    if confidence >= 0.55 or frame_count >= 3:  return "medium"
    return "low"

def post_incident(confidence: float, lat: float = None, lng: float = None,
                  frames: int = 1, camera_id: str = None, scenario: str = None,
                  frame_b64: str = None) -> dict | None:
    payload = {
        "confidence": round(float(confidence), 4),
        "frames_detected": frames,
        "camera_id": camera_id,
        "scenario_type": scenario,
    }
    if lat is not None:      payload["lat"]       = lat
    if lng is not None:      payload["lng"]       = lng
    if frame_b64 is not None: payload["frame_b64"] = frame_b64
    try:
        r = requests.post(f"{API_BASE}/api/incidents", json=payload, timeout=10)
        return r.json()
    except Exception as e:
        print(f"  \033[31m✗ Backend unreachable: {e}\033[0m")
        return None

def check_backend() -> bool:
    try:
        r = requests.get(f"{API_BASE}/", timeout=3)
        return r.status_code == 200
    except Exception:
        return False

# ── Video processor ──────────────────────────────────────────────────────────
def process_video(source, args):
    from ultralytics import YOLO

    if not MODEL_PATH.exists():
        print(f"\033[31m✗ Model not found: {MODEL_PATH}\033[0m")
        sys.exit(1)

    print(f"\033[94m→ Loading YOLOv8 model: {MODEL_PATH}\033[0m")
    model = YOLO(str(MODEL_PATH))

    # Determine camera coordinates
    lat   = args.lat
    lng   = args.lng

    print(f"\033[94m→ Opening source: {source}\033[0m")

    # ── Smart path resolution ────────────────────────────────────────────────
    # If given a bare filename, look in: cwd → project root → detector dir
    src_path = Path(source)
    if not src_path.is_absolute() and not src_path.exists():
        candidates = [
            Path.cwd() / source,
            _SCRIPT_DIR.parent / source,   # project root (one level up)
            _SCRIPT_DIR / source,          # detector/ itself
        ]
        for c in candidates:
            if c.exists():
                source = str(c)
                print(f"  \033[90m(resolved → {source})\033[0m")
                break
        else:
            # Still not found — show available video files to help the user
            print(f"\033[31m✗ Video not found: {src_path}\033[0m")
            found = []
            for search_dir in [Path.cwd(), _SCRIPT_DIR.parent, _SCRIPT_DIR]:
                found += list(search_dir.glob("*.mp4")) + list(search_dir.glob("*.avi")) + list(search_dir.glob("*.mov"))
            if found:
                print("\033[33m  Available video files:\033[0m")
                for f in sorted(set(found)):
                    print(f"    • {f}")
                print("\033[33m  Tip: use ../testing1.mp4 or the full path above\033[0m")
            return
    # ────────────────────────────────────────────────────────────────────────

    cap = cv2.VideoCapture(source)
    if not cap.isOpened():
        print(f"\033[31m✗ Cannot open: {source}\033[0m"); return


    fw = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH))
    fh = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    fps = int(cap.get(cv2.CAP_PROP_FPS)) or 25
    total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

    out_path = Path(_SCRIPT_DIR).parent / "detection_output.mp4"
    writer = cv2.VideoWriter(str(out_path), cv2.VideoWriter_fourcc(*"mp4v"), fps, (fw, fh))

    print(f"  Resolution: {fw}x{fh}  FPS: {fps}  Frames: {total_frames if total_frames > 0 else '∞'}")
    print(f"  Camera ID : {args.camera or 'default'}")
    print(f"  Coords    : {f'{lat},{lng}' if lat else 'auto (random near center)'}")
    print(f"  Output    : {out_path}\n")

    # Streaming state
    last_alert_time = 0
    alert_cooldown  = 3.0     # seconds between POSTs
    frames_proc     = 0
    frames_with_det = 0       # rolling window of detection frames
    start_time      = time.time()

    run_once = not args.loop

    try:
        while True:
            ret, frame = cap.read()
            if not ret:
                if args.loop and isinstance(source, str):
                    cap.set(cv2.CAP_PROP_POS_FRAMES, 0)   # rewind
                    continue
                break

            results = model.predict(frame, classes=[0], conf=0.40, verbose=False)
            boxes   = results[0].boxes
            frames_proc += 1

            if len(boxes) > 0:
                conf_max = float(boxes.conf.max())
                frames_with_det += 1
                severity = classify_severity(conf_max, frames_with_det)
                now = time.time()

                # Annotate frame
                for box in boxes:
                    x1, y1, x2, y2 = [int(v) for v in box.xyxy[0]]
                    c = float(box.conf)
                    color = (0, 0, 255) if c >= 0.75 else (0, 165, 255)
                    cv2.rectangle(frame, (x1, y1), (x2, y2), color, 2)
                    cv2.putText(frame, f"ACCIDENT {c:.0%}", (x1, y1 - 8),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.6, color, 2)

                # HUD overlay
                label = f"{SEVERITY_LABEL.get(severity, '')} Conf: {conf_max:.0%}"
                print(f"  [{datetime.now().strftime('%H:%M:%S')}] Frame {frames_proc:>5} | "
                      f"Detections: {len(boxes)} | Conf: {conf_max:.3f} | "
                      f"Severity: {severity.upper()}")

                if now - last_alert_time >= alert_cooldown:
                    # ── Capture annotated frame as JPEG for evidence ──────────
                    annotated = results[0].plot()  # numpy array with boxes drawn
                    # Resize to max 640px wide to keep payload small
                    h_ann, w_ann = annotated.shape[:2]
                    if w_ann > 640:
                        scale  = 640 / w_ann
                        annotated = cv2.resize(annotated, (640, int(h_ann * scale)))
                    # Add timestamp + camera + severity watermark
                    ts_text = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                    cam_text = f"CAM: {args.camera or 'default'}  |  SEV: {severity.upper()}  |  CONF: {conf_max:.0%}"
                    cv2.putText(annotated, ts_text, (8, annotated.shape[0]-28),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (255,255,255), 1, cv2.LINE_AA)
                    cv2.putText(annotated, cam_text, (8, annotated.shape[0]-10),
                                cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0,200,255), 1, cv2.LINE_AA)
                    # Encode as JPEG base64
                    ok, buf = cv2.imencode(".jpg", annotated, [cv2.IMWRITE_JPEG_QUALITY, 75])
                    frame_b64 = base64.b64encode(buf.tobytes()).decode("utf-8") if ok else None

                    result = post_incident(
                        confidence=conf_max,
                        lat=lat, lng=lng,
                        frames=frames_with_det,
                        camera_id=args.camera,
                        scenario=None,
                        frame_b64=frame_b64,
                    )
                    if result:
                        action = result.get("action", "?")
                        inc_id = result.get("incident_id", "?")
                        eta    = result.get("eta_scene")
                        print(f"  \033[92m✓ Backend: {action.upper()} {inc_id}"
                              f"{f' | ETA: {eta}m' if eta else ''}\033[0m")
                    last_alert_time = now
            else:
                # No detection: gradually decay frame counter
                if frames_with_det > 0:
                    frames_with_det = max(0, frames_with_det - 1)

            # Write annotated frame
            writer.write(results[0].plot())

            if frames_proc % 100 == 0:
                elapsed = time.time() - start_time
                print(f"\n  --- Progress: {frames_proc} frames | "
                      f"{frames_proc / elapsed:.1f} FPS | "
                      f"Detections: {frames_with_det} ---\n")

    except KeyboardInterrupt:
        print("\n\033[33mProcessing interrupted.\033[0m")
    finally:
        cap.release()
        writer.release()
        elapsed = time.time() - start_time
        print(f"\n\033[94m✓ Done: {frames_proc} frames in {elapsed:.1f}s "
              f"({frames_proc/elapsed:.1f} FPS)\033[0m")
        print(f"  Output: {out_path}")

# ── Scenario simulation (no video) ───────────────────────────────────────────
SCENARIO_CONFIGS = {
    # Generic — offsets from Pune Railway Station (18.5204, 73.8567)
    "highway":    {"confidence": 0.94, "frames": 12, "lat_off":  0.045, "lng_off": -0.060},  # Pune-Mumbai Expressway
    "severe":     {"confidence": 0.97, "frames": 20, "lat_off":  0.020, "lng_off":  0.005},  # Shivajinagar
    "pedestrian": {"confidence": 0.72, "frames":  5, "lat_off":  0.010, "lng_off": -0.018},  # FC Road / Deccan
    "multi":      {"confidence": 0.96, "frames": 18, "lat_off": -0.030, "lng_off":  0.065},  # Hadapsar
    "lowconf":    {"confidence": 0.45, "frames":  2, "lat_off":  0.015, "lng_off":  0.040},  # Viman Nagar
    # Hospital-targeted: absolute coords ~300 m from each Pune hospital
    "near_sassoon":   {"confidence": 0.94, "frames": 14, "abs_lat": 18.5262, "abs_lng": 73.8572},  # Sassoon General
    "near_ruby":      {"confidence": 0.91, "frames": 11, "abs_lat": 18.5258, "abs_lng": 73.8748},  # Ruby Hall Clinic
    "near_deenanath": {"confidence": 0.97, "frames": 19, "abs_lat": 18.5127, "abs_lng": 73.8325},  # Deenanath Mangeshkar
    "near_kem":       {"confidence": 0.88, "frames":  9, "abs_lat": 18.5192, "abs_lng": 73.8558},  # KEM Hospital
    "random":          None,
    "random_hospital": None,
}
LAT_C, LNG_C = 18.5204, 73.8567   # Pune, India — Pune Railway Station

def run_simulation(scenario: str):
    HOSPITAL_KEYS = ["near_sassoon", "near_ruby", "near_deenanath", "near_kem"]

    GENERIC_KEYS  = [k for k in SCENARIO_CONFIGS if k not in ("random", "random_hospital") and SCENARIO_CONFIGS[k] and "abs_lat" not in SCENARIO_CONFIGS[k]]

    if scenario == "random":
        scenario = random.choice(GENERIC_KEYS)
        print(f"\033[94m→ Random generic scenario: {scenario}\033[0m")
    elif scenario == "random_hospital":
        scenario = random.choice(HOSPITAL_KEYS)
        print(f"\033[94m→ Random hospital scenario: {scenario}\033[0m")

    cfg = SCENARIO_CONFIGS.get(scenario)
    if not cfg:
        print(f"\033[31m✗ Unknown scenario: {scenario}\033[0m"); return

    if "abs_lat" in cfg:
        import random as _r
        lat = cfg["abs_lat"] + (_r.random() - 0.5) * 0.002
        lng = cfg["abs_lng"] + (_r.random() - 0.5) * 0.002
    else:
        lat = LAT_C + cfg.get("lat_off", 0) + (random.random() - 0.5) * 0.01
        lng = LNG_C + cfg.get("lng_off", 0) + (random.random() - 0.5) * 0.01

    print(f"\033[94m→ Simulating scenario: {scenario.upper()}\033[0m")
    print(f"   Confidence: {cfg['confidence']:.0%}  |  Frames: {cfg['frames']}")
    print(f"   Location  : {lat:.5f}, {lng:.5f}")

    result = post_incident(
        confidence=cfg["confidence"], lat=lat, lng=lng,
        frames=cfg["frames"], camera_id=f"SIM_{scenario.upper()[:6]}",
        scenario=scenario,
    )
    if result:
        print(f"\n\033[92m✓ API Response:\033[0m\n{json.dumps(result, indent=2)}")
    else:
        print("\033[31m✗ Failed. Is the backend running?\033[0m")

# ── Test all scenarios ────────────────────────────────────────────────────────
def run_all_tests():
    print("\033[1m\n╔══════════════════════════════════════╗")
    print("║  GoldenHour AI — API Test Suite      ║")
    print("╚══════════════════════════════════════╝\033[0m\n")

    # Check backend
    if not check_backend():
        print("\033[31m✗ Backend not reachable at http://localhost:8000\033[0m")
        print("  Start it with: uv run python app.py")
        sys.exit(1)
    print("\033[92m✓ Backend online\033[0m\n")

    # Test system-state
    try:
        state = requests.get(f"{API_BASE}/api/system-state", timeout=5).json()
        print(f"✓ /api/system-state — {len(state['ambulances'])} ambulances, "
              f"{len(state['hospitals'])} hospitals\n")
    except Exception as e:
        print(f"✗ /api/system-state failed: {e}\n")

    # Test each scenario
    scenarios = ["highway", "severe", "pedestrian", "multi", "lowconf"]
    results   = []
    for s in scenarios:
        print(f"\033[94m→ Testing scenario: {s.upper()}\033[0m")
        cfg = SCENARIO_CONFIGS[s]
        lat = LAT_C + cfg["lat_off"]
        lng = LNG_C + cfg["lng_off"]
        r   = post_incident(cfg["confidence"], lat, lng, cfg["frames"],
                            camera_id=f"TEST_{s.upper()[:4]}", scenario=s)
        ok  = r is not None and "incident_id" in r
        status = "\033[92m✓ PASS\033[0m" if ok else "\033[31m✗ FAIL\033[0m"
        print(f"  {status} | {r}\n")
        results.append((s, ok))
        time.sleep(0.5)  # brief pause between tests

    # Test stats endpoint
    try:
        stats = requests.get(f"{API_BASE}/api/stats", timeout=5).json()
        print(f"✓ /api/stats → incidents_today={stats.get('incidents_today',0)}, "
              f"beds_free={stats.get('beds_free',0)}, avg_eta={stats.get('avg_eta_minutes')}\n")
    except Exception as e:
        print(f"✗ /api/stats failed: {e}\n")

    # Test simulate endpoint
    try:
        r = requests.post(f"{API_BASE}/api/simulate",
                          json={"scenario": "highway"}, timeout=5)
        print(f"✓ /api/simulate → {r.json()}\n")
    except Exception as e:
        print(f"✗ /api/simulate failed: {e}\n")

    # Summary
    passed = sum(1 for _, ok in results if ok)
    print(f"\033[1m─────────────────────────────────────")
    print(f"Result: {passed}/{len(results)} scenarios passed")
    print("─────────────────────────────────────\033[0m")

    return passed == len(results)

# ── CLI ──────────────────────────────────────────────────────────────────────
def main():
    parser = argparse.ArgumentParser(
        description="GoldenHour AI — YOLOv8 Accident Detector",
        formatter_class=argparse.RawTextHelpFormatter,
    )
    parser.add_argument("source", nargs="?", help="Video file path or camera index (0,1,...)")
    parser.add_argument("--camera", "-c", default=None, help="Camera ID tag (e.g. CAM_HWY1)")
    parser.add_argument("--lat",  type=float, default=None, help="Camera latitude")
    parser.add_argument("--lng",  type=float, default=None, help="Camera longitude")
    parser.add_argument("--loop", action="store_true", help="Loop video continuously")
    parser.add_argument("--simulate", "-s", default=None,
                        metavar="SCENARIO",
                        help="Simulate scenario without video: highway|severe|pedestrian|multi|lowconf|random")
    parser.add_argument("--test-all", action="store_true", help="Run full API test suite")
    args = parser.parse_args()

    if args.test_all:
        ok = run_all_tests()
        sys.exit(0 if ok else 1)

    if args.simulate:
        run_simulation(args.simulate)
        return

    if args.source is None:
        parser.print_help()
        return

    # Check backend before starting long video processing
    if not check_backend():
        print("\033[33m⚠ Backend not reachable — posting will be skipped.\033[0m")

    source = int(args.source) if args.source.isdigit() else args.source
    process_video(source, args)

if __name__ == "__main__":
    main()
