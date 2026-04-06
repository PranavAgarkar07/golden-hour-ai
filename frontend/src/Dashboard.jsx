import React, {
  useEffect, useRef, useState, useCallback
} from "react";
import { Link } from "react-router-dom";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const API  = "";
const WS   = `${location.protocol === "https:" ? "wss" : "ws"}://${location.host}/ws/dashboard`;

// ── Helpers ──────────────────────────────────────────────────────────────────
const haversineKm = (a, b) => {
  const R = 6371, t = x => x * Math.PI / 180;
  const dφ = t(b[0] - a[0]), dλ = t(b[1] - a[1]);
  const x  = Math.sin(dφ/2)**2 + Math.cos(t(a[0])) * Math.cos(t(b[0])) * Math.sin(dλ/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1-x));
};
const etaMin = (a, b, spd=60) => Math.max(1, Math.round(haversineKm(a,b) / spd * 60));
const ts = () => { const n=new Date(); return `[${String(n.getHours()).padStart(2,"0")}:${String(n.getMinutes()).padStart(2,"0")}:${String(n.getSeconds()).padStart(2,"0")}]`; };

const SEV_COLOR  = { low:"#8d99ae", medium:"#f4a261", high:"#E63946", critical:"#ff2040" };
const SEV_BADGE  = { low:"ap-sev-low", medium:"ap-sev-medium", high:"ap-sev-high", critical:"ap-sev-critical" };
const AMB_STATUS_COLOR = { Idle:"#2a9d8f", "En-route":"#f4a261", "On-scene":"#A8DADC", Transporting:"#457B9D" };

const OSRM = async (s, e) => {
  if (!s || !e) return [s, e].filter(Boolean);
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${s[1]},${s[0]};${e[1]},${e[0]}?overview=full&geometries=geojson`;
    const d = await (await fetch(url)).json();
    if (d.code === "Ok") return d.routes[0].geometry.coordinates.map(c => [c[1], c[0]]);
  } catch {}
  return [s, e];
};

// ── Number animate ────────────────────────────────────────────────────────────
function AnimNum({ val=0, suffix="" }) {
  const [disp, setDisp] = useState(0);
  const prev = useRef(0);
  useEffect(() => {
    const start = prev.current, end = val, dur = 600;
    const t0 = performance.now();
    const animate = ts => {
      const p = Math.min((ts - t0) / dur, 1);
      const ease = 1 - Math.pow(1 - p, 3);
      setDisp(Math.round(start + (end - start) * ease));
      if (p < 1) requestAnimationFrame(animate);
      else prev.current = end;
    };
    requestAnimationFrame(animate);
  }, [val]);
  return <>{disp}{suffix}</>;
}

// ── Alert overlay ─────────────────────────────────────────────────────────────
function AlertOverlay({ alert, onDismiss }) {
  useEffect(() => {
    if (!alert) return;
    const t = setTimeout(onDismiss, 5200);
    return () => clearTimeout(t);
  }, [alert, onDismiss]);
  if (!alert) return null;
  const sev = alert.severity || "high";
  return (
    <div className="ap-alert-overlay">
      <div className="ap-alert-card">
        <div className="ap-alert-stripe" style={{ background: SEV_COLOR[sev] }} />
        <div className="ap-alert-body">
          <div className="ap-alert-badge">🚨 ACCIDENT DETECTED</div>
          <div className="ap-alert-id">{alert.id}</div>
          <div className={`ap-sev-badge ${SEV_BADGE[sev]}`}>{sev.toUpperCase()}</div>
          <div className="ap-alert-meta">
            <div className="ap-alert-item">
              <div className="ap-alert-lbl">Confidence</div>
              <div className="ap-alert-val" style={{ color: SEV_COLOR[sev] }}>
                {Math.round((alert.confidence||0)*100)}%
              </div>
            </div>
            {alert.ambulance_id && <>
              <div className="ap-alert-item">
                <div className="ap-alert-lbl">Unit</div>
                <div className="ap-alert-val amber">{alert.ambulance_id}</div>
              </div>
            </>}
            {alert.eta_scene && <div className="ap-alert-item">
              <div className="ap-alert-lbl">ETA Scene</div>
              <div className="ap-alert-val green">{Math.round(alert.eta_scene)}m</div>
            </div>}
            {alert.hospital_name && <div className="ap-alert-item">
              <div className="ap-alert-lbl">Hospital</div>
              <div className="ap-alert-val" style={{color:"#A8DADC",fontSize:".72rem"}}>{alert.hospital_name}</div>
            </div>}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── KPI Bar ───────────────────────────────────────────────────────────────────
function KpiBar({ stats }) {
  if (!stats) return (
    <div className="ap-kpi-bar">
      {[...Array(4)].map((_, i) => <div key={i} className="ap-kpi-chip ap-kpi-skeleton" />)}
    </div>
  );
  return (
    <div className="ap-kpi-bar">
      <div className="ap-kpi-chip"><span className="ap-kpi-lbl">Today</span><span className="ap-kpi-val red"><AnimNum val={stats.incidents_today} /></span></div>
      <div className="ap-kpi-chip"><span className="ap-kpi-lbl">Confirmed</span><span className="ap-kpi-val amber"><AnimNum val={stats.confirmed_today} /></span></div>
      <div className="ap-kpi-chip"><span className="ap-kpi-lbl">Critical</span><span className="ap-kpi-val" style={{color:"#ff2040"}}><AnimNum val={stats.critical_today} /></span></div>
      <div className="ap-kpi-chip"><span className="ap-kpi-lbl">Deployed</span><span className="ap-kpi-val amber"><AnimNum val={stats.ambulances_deployed} /></span></div>
      <div className="ap-kpi-chip"><span className="ap-kpi-lbl">Idle Units</span><span className="ap-kpi-val green"><AnimNum val={stats.ambulances_idle} /></span></div>
      <div className="ap-kpi-chip"><span className="ap-kpi-lbl">Beds Free</span><span className="ap-kpi-val green"><AnimNum val={stats.beds_free} /><span style={{fontSize:".65rem",opacity:.6}}>/{stats.beds_total}</span></span></div>
      {stats.avg_eta_minutes && (
        <div className="ap-kpi-chip"><span className="ap-kpi-lbl">Avg ETA</span><span className="ap-kpi-val blue"><AnimNum val={Math.round(stats.avg_eta_minutes)} suffix="m" /></span></div>
      )}
    </div>
  );
}

// ── Map icon SVGs ─────────────────────────────────────────────────────────────
// Ambulance — side-view silhouette
const SVG_AMBULANCE = (col, glow) => `
<div style="
  width:42px;height:42px;border-radius:50%;
  background:${col};border:2.5px solid rgba(255,255,255,.95);
  display:flex;align-items:center;justify-content:center;
  box-shadow:0 3px 12px rgba(0,0,0,.55)${glow ? `,0 0 16px ${col}BB` : ''};
  transition:box-shadow .3s;
">
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="22" height="22" fill="white">
    <path d="M18 18.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0m-11 0a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0
    M5 8l1.5-4.5A1 1 0 0 1 7.42 3H15a1 1 0 0 1 1 1v4h3l3 4.5V17h-2.5A3 3 0 0 0 15 14.5a3 3 0 0 0-3 2.5H8.5A3 3 0 0 0 5.5 14.5 3 3 0 0 0 2 17H0v-3L5 8Z
    M10 6V8H8v2h2v2h2v-2h2V8h-2V6Z"/>
  </svg>
</div>`;

// Hospital — cross/H icon
const SVG_HOSPITAL = (col, full) => `
<div style="
  width:38px;height:38px;border-radius:7px;
  background:${col};border:2.5px solid rgba(255,255,255,.95);
  display:flex;align-items:center;justify-content:center;
  box-shadow:0 3px 12px rgba(0,0,0,.55),0 0 12px ${col}77;
">
  ${full
    ? `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="white">
        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm5 11h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"/>
       </svg>`
    : `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="20" height="20" fill="white">
        <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm-2 10h-4v4h-2v-4H7v-2h4V7h2v4h4v2z"/>
       </svg>`
  }
</div>`;

// Incident — warning triangle, severity-coloured, pulsing
const SVG_INCIDENT = (col, sev) => `
<div style="
  width:38px;height:38px;border-radius:50%;
  background:${col}22;border:2.5px solid ${col};
  display:flex;align-items:center;justify-content:center;
  box-shadow:0 3px 12px rgba(0,0,0,.55),0 0 0 0 ${col};
  animation:incPulse 1.4s infinite;
">
  <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="22" height="22">
    <path fill="${col}" d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"/>
  </svg>
</div>`;

// ── Leaflet Map ───────────────────────────────────────────────────────────────
function LiveMap({ incidents, ambulances, hospitals }) {
  const mapRef  = useRef(null);
  const inst    = useRef(null);
  const mRefs   = useRef({ i:{}, a:{}, h:{} });
  const lines   = useRef([]);

  useEffect(() => {
    if (inst.current) return;
    inst.current = L.map(mapRef.current, { zoomControl:false })
      .setView([18.5204, 73.8567], 13);  // Pune, India
    L.tileLayer("https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
      subdomains: ["0", "1", "2", "3"],
      attribution: "&copy; Google Maps",
      maxZoom: 20,
    }).addTo(inst.current);
    L.control.zoom({ position:"bottomright" }).addTo(inst.current);

    // Inject pulse keyframe for incident markers
    if (!document.getElementById("map-pulse-style")) {
      const s = document.createElement("style");
      s.id = "map-pulse-style";
      s.textContent = `
        @keyframes incPulse {
          0%   { box-shadow:0 0 0 0   rgba(230,57,70,.7), 0 3px 12px rgba(0,0,0,.55); }
          70%  { box-shadow:0 0 0 14px rgba(230,57,70,0), 0 3px 12px rgba(0,0,0,.55); }
          100% { box-shadow:0 0 0 0   rgba(230,57,70,0), 0 3px 12px rgba(0,0,0,.55); }
        }
      `;
      document.head.appendChild(s);
    }
  }, []);

  useEffect(() => {
    if (!inst.current) return;
    const map = inst.current;

    // Clear old polylines
    lines.current.forEach(l => map.removeLayer(l));
    lines.current = [];

    // ── Hospitals ──────────────────────────────────────────────────────────
    hospitals.forEach(h => {
      const beds = h.beds ?? h.beds_available ?? 0;
      const pct  = h.pct_full ?? (1 - beds/Math.max(h.total||1, 1)) * 100;
      const col  = beds === 0 ? "#E63946" : pct > 75 ? "#f4a261" : "#2a9d8f";
      const full = beds === 0;
      const icon = L.divIcon({
        className: "",
        html: SVG_HOSPITAL(col, full),
        iconSize:  [38, 38],
        iconAnchor:[19, 19],
        popupAnchor:[0, -22],
      });
      const popup = `<b>${h.name}</b><br>Level ${h.level||1} Trauma<br>Beds: ${beds}/${h.total||"?"}${full ? "<br><b style='color:#E63946'>FULL — diverting</b>" : ""}`;
      if (!mRefs.current.h[h.id]) {
        mRefs.current.h[h.id] = L.marker([h.lat, h.lng], {icon})
          .addTo(map).bindPopup(popup);
      } else {
        mRefs.current.h[h.id].setIcon(icon)
          .getPopup()?.setContent(popup);
      }
    });

    // ── Ambulances + routes ────────────────────────────────────────────────
    ambulances.forEach(async a => {
      const col  = AMB_STATUS_COLOR[a.status] || "#457B9D";
      const busy = a.status !== "Idle";
      const icon = L.divIcon({
        className: "",
        html: SVG_AMBULANCE(col, busy),
        iconSize:  [42, 42],
        iconAnchor:[21, 21],
        popupAnchor:[0, -24],
      });
      const popup = `<b>${a.id}</b><br><span style="color:${col}">${a.status}</span>${a.incident_id ? `<br>Mission: ${a.incident_id}` : ""}`;
      if (!mRefs.current.a[a.id]) {
        mRefs.current.a[a.id] = L.marker([a.lat, a.lng], {icon})
          .addTo(map).bindPopup(popup);
      } else {
        mRefs.current.a[a.id].setLatLng([a.lat, a.lng]).setIcon(icon)
          .getPopup()?.setContent(popup);
      }

      // Draw route lines
      if (busy && a.incident_id) {
        const inc  = incidents.find(i => i.id === a.incident_id);
        const hosp = hospitals.find(h => h.id === a.hospital_id);
        if (inc) {
          const c1 = await OSRM([a.lat, a.lng], [inc.lat, inc.lng]);
          const l1 = L.polyline(c1, { color:"#E63946", weight:4, opacity:.85, dashArray:"8 6" }).addTo(map);
          lines.current.push(l1);
        }
        if (inc && hosp) {
          const c2 = await OSRM([inc.lat, inc.lng], [hosp.lat, hosp.lng]);
          const l2 = L.polyline(c2, { color:"#457B9D", weight:4, opacity:.85, dashArray:"8 6" }).addTo(map);
          lines.current.push(l2);
        }
      }
    });

    // ── Incidents ──────────────────────────────────────────────────────────
    incidents.forEach(inc => {
      const sev = inc.severity || "high";
      const col = SEV_COLOR[sev];
      if (!mRefs.current.i[inc.id]) {
        const icon = L.divIcon({
          className: "",
          html: SVG_INCIDENT(col, sev),
          iconSize:  [38, 38],
          iconAnchor:[19, 19],
          popupAnchor:[0, -22],
        });
        mRefs.current.i[inc.id] = L.marker([inc.lat, inc.lng], {icon})
          .addTo(map)
          .bindPopup(
            `<b>${inc.id}</b><br>`+
            `<span style="color:${col};font-weight:700">${sev.toUpperCase()}</span><br>`+
            `Confidence: ${Math.round((inc.confidence||0)*100)}%<br>`+
            `Frames: ${inc.frames||1}`
          );
        map.flyTo([inc.lat, inc.lng], 14, { duration:1.5 });
      }
    });
  }, [incidents, ambulances, hospitals]);

  return <div ref={mapRef} style={{ width:"100%", height:"100%", zIndex:1 }} />;
}


// ── Dispatcher View ───────────────────────────────────────────────────────────

const SCENARIO_OPTIONS = [
  // Generic Pune locations
  { value:"highway",    label:"🚗 Highway — Pune–Mumbai Expressway",    group:"Generic" },
  { value:"severe",     label:"🆘 Severe — Shivajinagar Intersection",   group:"Generic" },
  { value:"pedestrian", label:"🚶 Pedestrian — FC Road / Deccan",        group:"Generic" },
  { value:"multi",      label:"💥 Multi-Vehicle — Hadapsar",             group:"Generic" },
  { value:"lowconf",    label:"🔍 Low-Confidence — Viman Nagar CCTV",   group:"Generic" },
  { value:"random",     label:"🎲 Random Generic Scenario",              group:"Generic" },
  // Near real Pune hospitals
  { value:"near_sassoon",    label:"🏥 Near Sassoon General Hospital",          group:"Hospital" },
  { value:"near_ruby",       label:"🏥 Near Ruby Hall Clinic",                  group:"Hospital" },
  { value:"near_deenanath",  label:"🏥 Near Deenanath Mangeshkar Hospital",     group:"Hospital" },
  { value:"near_kem",        label:"🏥 Near KEM Hospital Pune",                 group:"Hospital" },
  { value:"random_hospital", label:"🎲 Random Hospital Scenario",               group:"Hospital" },
];


function DispatcherView({ incidents, ambulances, hospitals, logs, onClearLogs, dispatch, onSimulate }) {
  const [scenario, setScenario] = useState("highway");
  const [simLoading, setSimLoading] = useState(false);

  const handleSim = async () => {
    setSimLoading(true);
    await onSimulate(scenario);
    setSimLoading(false);
  };

  return (
    <div className="ap-view ap-dispatcher">
      <LiveMap incidents={incidents} ambulances={ambulances} hospitals={hospitals} />
      <div className="ap-command-panel">
        <div className="ap-panel-header">
          <h2>Command Center</h2>
          <p>Live smart city tracking grid</p>
        </div>

        {/* Simulation trigger */}
        <div className="ap-sim-wrap">
          <select className="ap-sim-select" value={scenario} onChange={e => setScenario(e.target.value)}>
            <optgroup label="── Generic ──">
              {SCENARIO_OPTIONS.filter(o => o.group === "Generic").map(o =>
                <option key={o.value} value={o.value}>{o.label}</option>
              )}
            </optgroup>
            <optgroup label="── Near Hospital ──">
              {SCENARIO_OPTIONS.filter(o => o.group === "Hospital").map(o =>
                <option key={o.value} value={o.value}>{o.label}</option>
              )}
            </optgroup>
          </select>
          <button className="ap-btn ap-btn-danger ap-sim-btn" onClick={handleSim} disabled={simLoading}>
            {simLoading ? "⏳ Triggering…" : "⚠️ Simulate"}
          </button>
        </div>


        {/* Last dispatch info */}
        {dispatch && (
          <div className="ap-dispatch-card">
            <div className="ap-dispatch-title">Last Dispatch</div>
            <div className="ap-di-row"><span>Unit</span><b className="amber">{dispatch.ambulance_id}</b></div>
            {dispatch.eta_scene    && <div className="ap-di-row"><span>ETA to Scene</span><b className="red">{Math.round(dispatch.eta_scene)}m</b></div>}
            {dispatch.eta_hospital && <div className="ap-di-row"><span>ETA to Hospital</span><b className="blue">{Math.round(dispatch.eta_hospital)}m</b></div>}
            {dispatch.hospital_name && <div className="ap-di-row"><span>Hospital</span><b className="blue">{dispatch.hospital_name}</b></div>}
          </div>
        )}

        {/* Fleet status */}
        <div className="ap-fleet-section">
          <div className="ap-log-header"><h3>Fleet Status</h3></div>
          <div className="ap-fleet-grid">
            {ambulances.map(a => (
              <div key={a.id} className={`ap-fleet-chip ${a.status !== "Idle" ? "busy" : ""}`}>
                <div className="ap-fleet-dot" style={{ background: AMB_STATUS_COLOR[a.status]||"#8d99ae" }} />
                <div>
                  <div className="ap-fleet-id">{a.id}</div>
                  <div className="ap-fleet-status">{a.status}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Event log */}
        <div className="ap-log-header">
          <h3>System Log</h3>
          <button className="ap-btn-outline" onClick={onClearLogs}>Clear</button>
        </div>
        <div className="ap-log-container" id="event-log">
          {logs.length === 0
            ? <div className="ap-log-entry">No events yet.</div>
            : logs.map((l, i) => (
              <div key={i} className={`ap-log-entry ${l.type}`}>{l.msg}</div>
            ))
          }
        </div>
      </div>
    </div>
  );
}

// ── Driver View ───────────────────────────────────────────────────────────────
function DriverView({ ambulances, dispatch, onAction, credits }) {
  const amb  = ambulances.find(a => a.id === "AMB-01");
  const inc  = amb?.incident_id;
  const stat = amb?.status || "Idle";
  const sev  = dispatch?.severity || "high";

  // Mission progress steps
  const STEPS = ["Dispatched","En-route","On-scene","Transporting","Complete"];
  const stepIdx = { Idle:-1, "En-route":1, "On-scene":2, Transporting:3 };
  const curStep = stepIdx[stat] ?? (inc ? 0 : -1);

  return (
    <div className="ap-view ap-driver-view">
      <div className="ap-driver-outer">
        {/* Mobile frame */}
        <div className="ap-mobile">
          <div className="ap-mobile-notch" />
          <div className="ap-mobile-header">
            <div className="ap-mobile-top">
              <h3>AMB-01 TERMINAL</h3>
              <div className="ap-credits-badge">⭐ {credits} CR</div>
            </div>
            <h1 style={{ color: AMB_STATUS_COLOR[stat]||"#8d99ae", fontSize:"1.4rem", marginTop:".25rem" }}>
              {stat === "Idle" ? "IDLE" : stat.toUpperCase()}
            </h1>
          </div>

          {/* Mission progress bar */}
          {inc && (
            <div className="ap-mission-steps">
              {STEPS.map((s, i) => (
                <div key={s} className={`ap-step ${i <= curStep ? "done" : ""} ${i === curStep ? "current" : ""}`}>
                  <div className="ap-step-dot" />
                  <div className="ap-step-label">{s}</div>
                </div>
              ))}
            </div>
          )}

          <div className="ap-driver-content">
            {inc ? (
              <>
                <div className={`ap-driver-card ap-driver-alert`} style={{ borderColor: SEV_COLOR[sev] }}>
                  <div className="ap-driver-status">🚨 {sev.toUpperCase()} INCIDENT</div>
                  <h2>{inc}</h2>
                  {dispatch?.eta_scene && (
                    <div className="ap-driver-eta">{String(Math.round(dispatch.eta_scene)).padStart(2,"0")}:00</div>
                  )}
                  <p style={{ color:"#8d99ae", fontSize:".8rem" }}>ETA to Scene</p>
                  {dispatch?.hospital_name && <div className="ap-drop-off">🏥 {dispatch.hospital_name}</div>}
                  <div className="ap-conf-chip">
                    CONF: {Math.round((dispatch?.confidence||0)*100)}% · Frames: {dispatch?.frames||"?"}
                  </div>
                </div>
                <div className="ap-driver-card">
                  {stat === "En-route" && (
                    <button className="ap-driver-action ap-da-amber"
                      onClick={() => onAction("AMB-01","On-scene")}>
                      📍 Arrived at Scene
                    </button>
                  )}
                  {stat === "On-scene" && (
                    <button className="ap-driver-action ap-da-blue"
                      onClick={() => onAction("AMB-01","Transporting")}>
                      🧑‍⚕️ Patient Secured — Transporting
                    </button>
                  )}
                  {stat === "Transporting" && (
                    <button className="ap-driver-action ap-da-green"
                      onClick={() => onAction("AMB-01","Idle")}>
                      ✅ Handover Complete
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="ap-driver-card" style={{ marginTop:"auto", marginBottom:"auto", textAlign:"center" }}>
                {credits > 0 && (
                  <div style={{ color:"#f4a261", fontFamily:"'Bebas Neue',sans-serif", fontSize:"2rem", marginBottom:".5rem" }}>
                    +150 CR Earned
                  </div>
                )}
                <p style={{ color:"#8d99ae", fontSize:".9rem" }}>Awaiting Central Dispatch…</p>
              </div>
            )}
          </div>
        </div>

        {/* Side stats */}
        <div className="ap-driver-stats">
          <h3 className="ap-stats-title">Unit Status</h3>
          {ambulances.map(a => (
            <div key={a.id} className="ap-unit-card">
              <div className="ap-unit-id">{a.id}</div>
              <div className="ap-unit-status" style={{ color: AMB_STATUS_COLOR[a.status]||"#8d99ae" }}>
                {a.status}
              </div>
              {a.incident_id && <div className="ap-unit-mission">Mission: {a.incident_id}</div>}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// ── Hospital View ─────────────────────────────────────────────────────────────
function HospitalView({ hospitals, onUpdateBeds }) {
  return (
    <div className="ap-view ap-hospital">
      <div className="ap-admin-header">
        <h1>Hospital Command</h1>
        <p>Real-time Trauma Bed Capacity — Level 1 &amp; 2 Trauma Centers</p>
      </div>
      <div className="ap-hospital-grid">
        {hospitals.map(h => {
          const beds   = h.beds ?? 0;
          const total  = h.total ?? 10;
          const pct    = Math.round((1 - beds / Math.max(total, 1)) * 100);
          const color  = beds === 0 ? "#E63946" : pct > 75 ? "#f4a261" : "#2a9d8f";
          const status = beds === 0 ? "FULL" : pct >= 75 ? "BUSY" : "OPEN";
          const statusClass = beds === 0 ? "ap-hstat-full" : pct >= 75 ? "ap-hstat-busy" : "ap-hstat-open";
          const topCol = { 1:"#E63946", 2:"#f4a261", 3:"#2a9d8f" }[h.level||1];

          return (
            <div key={h.id} className="ap-hospital-card" style={{ borderTop:`3px solid ${topCol}` }}>
              <div className="ap-h-top">
                <div>
                  <h3>{h.name}</h3>
                  <p>ID: {h.id} | Level {h.level||1} Trauma</p>
                </div>
                <div className={`ap-hosp-status ${statusClass}`}>{status}</div>
              </div>

              {/* Capacity bar */}
              <div>
                <div className="ap-cap-labels">
                  <span>Capacity</span>
                  <span style={{ color }}>{beds}/{total} beds free</span>
                </div>
                <div className="ap-cap-track">
                  <div className="ap-cap-fill" style={{ width:`${pct}%`, background:color }} />
                </div>
              </div>

              {/* Bed counter */}
              <div className="ap-bed-counter">
                <button className="ap-bed-btn" onClick={() => onUpdateBeds(h.id, -1)}>−</button>
                <div className={`ap-bed-count ${beds === 0 ? "ap-bed-low" : ""}`}>{beds}</div>
                <button className="ap-bed-btn" onClick={() => onUpdateBeds(h.id,  1)}>+</button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Incidents View (new) ──────────────────────────────────────────────────────
function IncidentsView({ incidents }) {
  const [lightbox, setLightbox] = useState(null); // incident object

  return (
    <div className="ap-view ap-incidents-view">
      <div className="ap-admin-header">
        <h1>Incident Registry</h1>
        <p>Evidence-grade snapshots captured at the moment of detection — most recent first</p>
      </div>

      {incidents.length === 0 && (
        <div style={{ padding:"3rem", color:"#8d99ae", textAlign:"center", fontSize:".95rem" }}>
          No incidents yet. Simulate one from the Dispatcher view or run the detector against a video.
        </div>
      )}

      {/* Evidence card grid */}
      <div className="ap-evidence-grid">
        {incidents.map(inc => {
          const sev  = inc.severity || "medium";
          const col  = SEV_COLOR[sev];
          const time = new Date(inc.timestamp).toLocaleTimeString("en-IN", { hour12:true });
          const date = new Date(inc.timestamp).toLocaleDateString("en-IN");
          return (
            <div key={inc.id}
              className="ap-evidence-card"
              style={{ "--sev-col": col }}
              onClick={() => inc.has_frame && setLightbox(inc)}
            >
              {/* Frame thumbnail */}
              <div className="ap-evidence-img-wrap">
                {inc.has_frame
                  ? <img
                      className="ap-evidence-img"
                      src={inc.frame_url}
                      alt={`Accident frame ${inc.id}`}
                      loading="lazy"
                    />
                  : <div className="ap-evidence-placeholder">
                      <svg viewBox="0 0 24 24" width="40" height="40" fill="none" stroke="currentColor" strokeWidth="1.5">
                        <path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                      </svg>
                      <span>No frame captured</span>
                      <span style={{fontSize:".7rem",color:"#555"}}>Use detector with video</span>
                    </div>
                }
                {/* Severity ribbon */}
                <div className="ap-evidence-ribbon" style={{ background: col }}>
                  {sev.toUpperCase()}
                </div>
                {/* Click hint */}
                {inc.has_frame && (
                  <div className="ap-evidence-hint">🔍 Click to expand</div>
                )}
              </div>

              {/* Info panel */}
              <div className="ap-evidence-info">
                <div className="ap-evidence-id">{inc.id}</div>

                <div className="ap-evidence-row">
                  <span className="ap-evidence-label">📅 Date</span>
                  <span>{date} {time}</span>
                </div>
                <div className="ap-evidence-row">
                  <span className="ap-evidence-label">📍 Location</span>
                  <span className="ap-evidence-coords">
                    {inc.lat?.toFixed(5)}, {inc.lng?.toFixed(5)}
                  </span>
                </div>
                <div className="ap-evidence-row">
                  <span className="ap-evidence-label">📷 Camera</span>
                  <span>{inc.camera_id || "—"}</span>
                </div>
                <div className="ap-evidence-row">
                  <span className="ap-evidence-label">🎯 Confidence</span>
                  <span style={{ color: col, fontWeight:700 }}>
                    {Math.round((inc.confidence||0)*100)}%
                  </span>
                </div>
                <div className="ap-evidence-row">
                  <span className="ap-evidence-label">🎞️ Frames</span>
                  <span>{inc.frames || 1} detected</span>
                </div>
                <div className="ap-evidence-row">
                  <span className="ap-evidence-label">🚦 Status</span>
                  <span style={{ color: inc.status === "confirmed" ? "#2a9d8f" : "#f4a261", fontWeight:600 }}>
                    {inc.status}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Lightbox modal */}
      {lightbox && (
        <div className="ap-lightbox-overlay" onClick={() => setLightbox(null)}>
          <div className="ap-lightbox-box" onClick={e => e.stopPropagation()}>
            <button className="ap-lightbox-close" onClick={() => setLightbox(null)}>✕</button>
            <img
              src={lightbox.frame_url}
              alt={`Evidence — ${lightbox.id}`}
              className="ap-lightbox-img"
            />
            <div className="ap-lightbox-meta">
              <div>
                <span className="ap-lightbox-id">{lightbox.id}</span>
                <span className={`ap-sev-badge ${SEV_BADGE[lightbox.severity||"medium"]}`} style={{marginLeft:".75rem"}}>
                  {(lightbox.severity||"medium").toUpperCase()}
                </span>
              </div>
              <div className="ap-lightbox-details">
                <span>📷 {lightbox.camera_id || "Unknown camera"}</span>
                <span>📍 {lightbox.lat?.toFixed(5)}, {lightbox.lng?.toFixed(5)}</span>
                <span>🎯 Conf: {Math.round((lightbox.confidence||0)*100)}%</span>
                <span>🕐 {new Date(lightbox.timestamp).toLocaleString("en-IN")}</span>
              </div>
              <a
                href={lightbox.frame_url}
                download={`${lightbox.id}.jpg`}
                className="ap-btn ap-btn-secondary"
                style={{fontSize:".8rem",padding:".5rem 1rem",marginTop:".5rem",display:"inline-block"}}
              >
                ⬇️ Download Evidence
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


// ── Mission Theater ────────────────────────────────────────────────────────────────
const PHASE_LABELS = [
  { icon:"📹", label:"CCTV Detection",  sub:"AI analysing camera feed" },
  { icon:"🤖", label:"AI Dispatch",      sub:"Computing optimal route" },
  { icon:"🚑", label:"En Route",         sub:"Ambulance racing to scene" },
  { icon:"🏥", label:"On Scene",         sub:"Patient being loaded" },
  { icon:"💨", label:"Transporting",     sub:"Racing to hospital" },
  { icon:"✅", label:"Delivered",        sub:"Patient handed over" },
];

// Particle burst helper
function Particles({ active }) {
  if (!active) return null;
  const pts = Array.from({ length: 28 }, (_, i) => ({
    angle: (i / 28) * 360,
    r: 60 + Math.random() * 90,
    col: ["#2a9d8f","#f4a261","#A8DADC","#fff","#E63946","#FFD166"][i % 6],
    delay: Math.random() * 0.4,
    size: 6 + Math.random() * 8,
  }));
  return (
    <div className="mt-particles">
      {pts.map((p, i) => {
        const rad = (p.angle * Math.PI) / 180;
        return (
          <div key={i} className="mt-particle" style={{
            background: p.col,
            width: p.size, height: p.size,
            "--tx": `${Math.cos(rad) * p.r}px`,
            "--ty": `${Math.sin(rad) * p.r}px`,
            animationDelay: `${p.delay}s`,
          }} />
        );
      })}
    </div>
  );
}

// ECG heartbeat SVG line
function HeartbeatLine({ active }) {
  return (
    <div className="mt-ecg-wrap">
      <svg viewBox="0 0 400 60" className={`mt-ecg${active ? " mt-ecg-active" : ""}` } preserveAspectRatio="none">
        <polyline
          points="0,30 40,30 55,30 65,5 75,55 85,30 95,30 135,30 150,30 160,5 170,55 180,30 190,30 230,30 245,30 255,5 265,55 275,30 285,30 400,30"
          fill="none" stroke="#2a9d8f" strokeWidth="2"
          className="mt-ecg-path"
        />
      </svg>
      <div className="mt-ecg-label">{active ? "PATIENT STABLE" : "MONITORING…"}</div>
    </div>
  );
}

// Mini map for route animation
function MissionMiniMap({ incident, ambulance, hospital, phase }) {
  const mapRef  = useRef(null);
  const inst    = useRef(null);
  const aMkr    = useRef(null);
  const routePts= useRef([]);
  const animRef = useRef(null);
  const progRef = useRef(0);

  useEffect(() => {
    if (inst.current || !mapRef.current) return;
    inst.current = L.map(mapRef.current, { zoomControl:false, attributionControl:false })
      .setView([18.5204, 73.8567], 13);
    L.tileLayer("https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}", {
      subdomains:["0","1","2","3"], maxZoom:20,
    }).addTo(inst.current);
  }, []);

  useEffect(() => {
    const map = inst.current;
    if (!map || !incident || !ambulance || !hospital) return;

    const iPos = [incident.lat, incident.lng];
    const aPos = [ambulance.lat, ambulance.lng];
    const hPos = [hospital.lat, hospital.lng];

    // Incident marker — pulsing red
    L.marker(iPos, { icon: L.divIcon({ className:"", html:`
      <div style="width:18px;height:18px;border-radius:50%;
        background:#E63946;box-shadow:0 0 0 0 #E63946;
        animation:mtIncPulse 1.2s infinite">
      </div>`, iconSize:[18,18], iconAnchor:[9,9] }) }).addTo(map);

    // Hospital marker — green square
    L.marker(hPos, { icon: L.divIcon({ className:"", html:`
      <div style="width:20px;height:20px;border-radius:4px;
        background:#2a9d8f;display:flex;align-items:center;
        justify-content:center;color:#fff;font-size:.7rem;font-weight:800">H</div>`,
      iconSize:[20,20], iconAnchor:[10,10] }) }).addTo(map);

    // Ambulance moving marker
    const ambIcon = L.divIcon({ className:"", html:`
      <div class="mt-amb-marker">🚑</div>`,
      iconSize:[28,28], iconAnchor:[14,14] });
    aMkr.current = L.marker(aPos, { icon: ambIcon }).addTo(map);

    // Draw routes and start animation
    Promise.all([
      OSRM(aPos, iPos),
      OSRM(iPos, hPos),
    ]).then(([toLeg, hospLeg]) => {
      const toLegFull  = toLeg.length > 2 ? toLeg  : [aPos, iPos];
      const hospLegFull= hospLeg.length > 2 ? hospLeg : [iPos, hPos];

      // Draw static routes
      L.polyline(toLegFull,  { color:"#f4a261", weight:3, opacity:.6, dashArray:"6 4" }).addTo(map);
      L.polyline(hospLegFull,{ color:"#457B9D", weight:3, opacity:.6, dashArray:"6 4" }).addTo(map);

      // Fit map
      const allPts = [...toLegFull, ...hospLegFull];
      map.fitBounds(L.latLngBounds(allPts).pad(0.15));

      // Combine legs for phase 2 (to-scene) vs phase 4 (to-hospital)
      routePts.current = { toLeg: toLegFull, hospLeg: hospLegFull };
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incident, ambulance, hospital]);

  // Animate ambulance along route based on phase
  useEffect(() => {
    if (!aMkr.current) return;
    if (animRef.current) cancelAnimationFrame(animRef.current);

    const { toLeg, hospLeg } = routePts.current || {};
    const pts = phase === 2 ? toLeg : phase === 4 ? hospLeg : null;
    if (!pts || pts.length < 2) return;

    progRef.current = 0;
    const totalDist = pts.reduce((acc, p, i) =>
      i === 0 ? 0 : acc + haversineKm(pts[i-1], p), 0);
    const SPEED = 0.0002; // progress per ms (visual speed)

    let last = null;
    const step = (now) => {
      if (!last) last = now;
      progRef.current = Math.min(1, progRef.current + (now - last) * SPEED);
      last = now;

      // Interpolate position along route polyline
      const target = progRef.current * totalDist;
      let covered = 0;
      for (let i = 1; i < pts.length; i++) {
        const seg = haversineKm(pts[i-1], pts[i]);
        if (covered + seg >= target) {
          const t = (target - covered) / seg;
          const lat = pts[i-1][0] + (pts[i][0] - pts[i-1][0]) * t;
          const lng = pts[i-1][1] + (pts[i][1] - pts[i-1][1]) * t;
          aMkr.current?.setLatLng([lat, lng]);
          break;
        }
        covered += seg;
      }
      if (progRef.current < 1) animRef.current = requestAnimationFrame(step);
    };
    animRef.current = requestAnimationFrame(step);
    return () => { if (animRef.current) cancelAnimationFrame(animRef.current); };
  }, [phase]);

  return <div ref={mapRef} className="mt-mini-map" />;
}

function MissionTheater({ mission, onClear }) {
  const [elapsed, setElapsed] = useState(0);
  const [showParticles, setShowParticles] = useState(false);

  // Derive numeric phase from ambulance status
  const STATUS_PHASE = { "En-route":2, "On-scene":3, Transporting:4, Idle:5 };
  const phase = mission
    ? (STATUS_PHASE[mission.ambStatus] ?? 1)
    : 0;

  // Show particles when delivered
  useEffect(() => {
    if (phase === 5) {
      setShowParticles(true);
      const t = setTimeout(() => setShowParticles(false), 3000);
      return () => clearTimeout(t);
    }
  }, [phase]);

  // Elapsed timer
  useEffect(() => {
    if (!mission) return;
    const t0 = mission.startTime;
    const iv = setInterval(() => setElapsed(Math.floor((Date.now() - t0) / 1000)), 1000);
    return () => clearInterval(iv);
  }, [mission?.startTime]);

  if (!mission) return (
    <div className="mt-empty">
      <div className="mt-empty-icon">📡</div>
      <div className="mt-empty-title">Awaiting Incident</div>
      <div className="mt-empty-sub">Mission Theater activates automatically<br/>when a new accident is detected</div>
      <div className="mt-radar"><div/><div/><div/></div>
    </div>
  );

  const fmtElapsed = `${String(Math.floor(elapsed/60)).padStart(2,"0")}:${String(elapsed%60).padStart(2,"0")}`;
  const sev = mission.incident?.severity || "high";
  const sevCol = SEV_COLOR[sev];

  return (
    <div className="mt-root">

      {/* ── Header bar ── */}
      <div className="mt-header">
        <div className="mt-header-left">
          <span className="mt-mission-id">{mission.incident?.id}</span>
          <span className="mt-sev-chip" style={{ background:`${sevCol}22`, color:sevCol, border:`1px solid ${sevCol}55` }}>
            {sev.toUpperCase()}
          </span>
        </div>
        <div className="mt-timer">
          <div className="mt-timer-dot" />
          MISSION TIME &nbsp; <strong>{fmtElapsed}</strong>
        </div>
        <button className="mt-close-btn" onClick={onClear}>✕ Clear</button>
      </div>

      {/* ── Phase progress bar ── */}
      <div className="mt-phase-bar">
        {PHASE_LABELS.map((p, i) => {
          const state = i < phase ? "done" : i === phase ? "active" : "pending";
          return (
            <div key={i} className={`mt-phase-step mt-step-${state}`}>
              <div className="mt-step-icon">
                {state === "done" ? "✓" : p.icon}
              </div>
              <div className="mt-step-label">{p.label}</div>
              {i < 5 && <div className="mt-step-connector"><div className="mt-step-fill" style={{width: state==="done" ? "100%" : "0%"}} /></div>}
            </div>
          );
        })}
      </div>

      {/* ── Body: mini-map + phase detail ── */}
      <div className="mt-body">
        {/* Left: animated map */}
        <div className="mt-map-panel">
          <MissionMiniMap
            incident={mission.incident}
            ambulance={mission.ambulance}
            hospital={mission.hospital}
            phase={phase}
          />
          <div className="mt-map-label">
            {phase <= 2 && "🔴 Ambulance en route to accident scene"}
            {phase === 3 && "🟡 Ambulance on scene — loading patient"}
            {phase >= 4 && "🔵 Transporting patient to hospital"}
          </div>
        </div>

        {/* Right: phase cards */}
        <div className="mt-phases-panel">

          {/* Phase 0–1: CCTV / Dispatch */}
          {phase <= 1 && (
            <div className="mt-phase-card mt-card-detect">
              <div className="mt-radar-ring" />
              <div className="mt-cctv-icon">📹</div>
              <div className="mt-phase-title">Accident Detected</div>
              <div className="mt-phase-detail">
                <div>📍 {mission.incident?.lat?.toFixed(4)}, {mission.incident?.lng?.toFixed(4)}</div>
                <div>📷 Camera: {mission.incident?.camera_id || "—"}</div>
                <div>🎯 Confidence: <strong style={{color:sevCol}}>{Math.round((mission.incident?.confidence||0)*100)}%</strong></div>
                <div>🎞️ {mission.incident?.frames || 1} frames confirmed</div>
              </div>
              {mission.incident?.has_frame && (
                <img src={mission.incident.frame_url} className="mt-evidence-thumb" alt="evidence" />
              )}
            </div>
          )}

          {/* Phase 2: En Route */}
          {phase === 2 && (
            <div className="mt-phase-card mt-card-enroute">
              <div className="mt-amb-anim">🚑</div>
              <div className="mt-phase-title">Ambulance Dispatched</div>
              <div className="mt-phase-detail">
                <div>🚑 Unit: <strong>{mission.ambulance?.id}</strong></div>
                <div>⏱️ ETA to scene: <strong style={{color:"#f4a261"}}>{Math.round(mission.etaScene||0)} min</strong></div>
                <div>📍 Incident: {mission.incident?.lat?.toFixed(4)}, {mission.incident?.lng?.toFixed(4)}</div>
                <div>🔴 Severity: <span style={{color:sevCol,fontWeight:700}}>{sev.toUpperCase()}</span></div>
              </div>
              <div className="mt-signal-waves">
                <div/><div/><div/>
              </div>
            </div>
          )}

          {/* Phase 3: On Scene */}
          {phase === 3 && (
            <div className="mt-phase-card mt-card-onscene">
              <div className="mt-stretch-anim">
                <div className="mt-stretcher" />
                <div className="mt-crossbar">🏥</div>
              </div>
              <div className="mt-phase-title">Patient Loading</div>
              <div className="mt-phase-detail">
                <div>🚑 <strong>{mission.ambulance?.id}</strong> on scene</div>
                <div>🩺 Emergency triage in progress</div>
                <div>🏥 Destination: <strong>{mission.hospital?.name}</strong></div>
                <div>🔵 Bed reserved — Level {mission.hospital?.level} Trauma</div>
              </div>
              <HeartbeatLine active={true} />
            </div>
          )}

          {/* Phase 4: Transporting */}
          {phase === 4 && (
            <div className="mt-phase-card mt-card-transport">
              <div className="mt-transport-anim">
                <span className="mt-amb-zoom">🚑</span>
                <div className="mt-road-lines"><div/><div/><div/></div>
              </div>
              <div className="mt-phase-title">Transporting to Hospital</div>
              <div className="mt-phase-detail">
                <div>🏥 Destination: <strong>{mission.hospital?.name}</strong></div>
                <div>⏱️ ETA to hospital: <strong style={{color:"#457B9D"}}>{Math.round(mission.etaHosp||0)} min</strong></div>
                <div>🚨 Lights &amp; sirens active</div>
                <div>📡 Hospital notified — team standing by</div>
              </div>
              <HeartbeatLine active={false} />
            </div>
          )}

          {/* Phase 5: Delivered */}
          {phase >= 5 && (
            <div className="mt-phase-card mt-card-delivered">
              <Particles active={showParticles} />
              <div className="mt-check-anim">
                <svg viewBox="0 0 52 52" width="64" height="64">
                  <circle cx="26" cy="26" r="24" fill="none" stroke="#2a9d8f" strokeWidth="3" className="mt-check-circle" />
                  <path d="M14 26 l8 8 l16-16" fill="none" stroke="#2a9d8f" strokeWidth="3" strokeLinecap="round" className="mt-check-tick" />
                </svg>
              </div>
              <div className="mt-phase-title" style={{color:"#2a9d8f"}}>Patient Delivered ✓</div>
              <div className="mt-phase-detail">
                <div>🏥 <strong>{mission.hospital?.name}</strong></div>
                <div>⏱️ Total mission time: <strong>{fmtElapsed}</strong></div>
                <div>🛏️ Bed handed over — ICU team ready</div>
                <div style={{color:"#2a9d8f",fontWeight:600}}>🟢 GoldenHour saved!</div>
              </div>
              <HeartbeatLine active={true} />
            </div>
          )}

        </div>{/* mt-phases-panel */}
      </div>{/* mt-body */}

      {/* ── Bottom info strip ── */}
      <div className="mt-info-strip">
        <div><span className="mt-strip-label">Incident</span><span>{mission.incident?.id}</span></div>
        <div><span className="mt-strip-label">Unit</span><span>{mission.ambulance?.id || "—"}</span></div>
        <div><span className="mt-strip-label">Hospital</span><span>{mission.hospital?.name || "—"}</span></div>
        <div><span className="mt-strip-label">Severity</span><span style={{color:sevCol,fontWeight:700}}>{sev.toUpperCase()}</span></div>
        <div><span className="mt-strip-label">Confidence</span><span>{Math.round((mission.incident?.confidence||0)*100)}%</span></div>
      </div>

    </div>
  );
}

function ArchView() {
  return (
    <div className="ap-view ap-arch-view">
      <div className="ap-arch-container">
        <h2>System Architecture</h2>
        <div className="ap-arch-flow">
          <div className="ap-arch-row">
            <div className="ap-arch-box">📹 CCTV / Camera Feed</div>
            <div className="ap-arch-box">🎥 Pre-recorded Video</div>
          </div>
          <div className="ap-arch-arrow">⬇️ Frames → detector/detect.py</div>
          <div className="ap-arch-row">
            <div className="ap-arch-box ap-arch-hl">
              🧠 YOLOv8 Edge Model<br/>
              <span style={{fontSize:".75rem",color:"#888"}}>Class 0 (Accident) · conf ≥ 0.40</span>
            </div>
          </div>
          <div className="ap-arch-arrow">⬇️ POST /api/incidents (confidence, lat, lng, frames)</div>
          <div className="ap-arch-row">
            <div className="ap-arch-box ap-arch-hl">
              ⚙️ FastAPI Dispatcher<br/>
              <span style={{fontSize:".75rem",color:"#888"}}>Haversine routing · ETA · Severity scoring</span>
            </div>
          </div>
          <div className="ap-arch-arrow">⬇️ WebSocket broadcast → React dashboard</div>
          <div className="ap-arch-row">
            <div className="ap-arch-box">🚑 Nearest Idle Ambulance</div>
            <div className="ap-arch-box">🏥 Level-1 Hospital (beds &gt; 0)</div>
          </div>
        </div>
        <div className="ap-api-ref">
          <h3>API Reference</h3>
          <div className="ap-api-grid">
            {[
              ["POST","/api/incidents",   "Detector → report detection"],
              ["POST","/api/simulate",    "Trigger scenario: highway|severe|pedestrian|multi"],
              ["GET", "/api/system-state","Full fleet + hospital snapshot"],
              ["GET", "/api/stats",       "KPI aggregates (today)"],
              ["GET", "/api/incidents",   "Incident history (limit=50)"],
              ["POST","/api/ambulances/:id/status","Update ambulance state"],
              ["POST","/api/hospitals/:id/beds",   "Adjust bed count (delta)"],
              ["POST","/api/reset",       "Reset all units to initial state"],
              ["WS",  "/ws/dashboard",   "Real-time event stream"],
            ].map(([m,u,d]) => (
              <div key={u} className="ap-api-row">
                <span className={`ap-method ${m.toLowerCase()}`}>{m}</span>
                <code className="ap-api-url">{u}</code>
                <span className="ap-api-desc">{d}</span>
              </div>
            ))}
          </div>
        </div>
        <p style={{ marginTop:"2rem", color:"#8d99ae", fontStyle:"italic" }}>
          "Every Second Matters — AI Can Save Lives"
        </p>
      </div>
    </div>
  );
}

// ── Main Dashboard ────────────────────────────────────────────────────────────
const NAVS = [
  { id:"mission",    label:"🎬 Live Mission" },
  { id:"dispatcher", label:"📍 Dispatcher" },
  { id:"driver",     label:"🚑 Driver App" },
  { id:"hospital",   label:"🏥 Hospital Admin" },
  { id:"incidents",  label:"📋 Incident Registry" },
  { id:"arch",       label:"⚙️ Architecture" },
];

export default function Dashboard() {
  const [view,         setView]      = useState("dispatcher");
  const [incidents,    setInc]       = useState([]);
  const [ambulances,   setAmbs]      = useState([]);
  const [hospitals,    setHosps]     = useState([]);
  const [logs,         setLogs]      = useState([{ msg:"[Init] System loaded.", type:"info" }]);
  const [alertData,    setAlert]     = useState(null);
  const [dispatch,     setDispatch]  = useState(null);
  const [credits,      setCredits]   = useState(0);
  const [stats,        setStats]     = useState(null);
  const [wsStatus,     setWsStatus]  = useState("connecting");
  const [activeMission,setMission]   = useState(null);
  // activeMission: { incident, ambulance, hospital, ambStatus, startTime, etaScene, etaHosp }
  const wsRef          = useRef(null);
  const ambulancesRef  = useRef([]);   // live mirror of ambulances state for WS callbacks
  const hospitalsRef   = useRef([]);   // live mirror of hospitals  state for WS callbacks

  const addLog = useCallback((msg, type="info") =>
    setLogs(p => [{ msg:`${ts()} ${msg}`, type }, ...p.slice(0,99)]), []);

  const fetchState = useCallback(async () => {
    try {
      const [s, st] = await Promise.all([
        fetch(`${API}/api/system-state`).then(r => r.json()),
        fetch(`${API}/api/stats`).then(r => r.json()),
      ]);
      setInc(s.incidents); setAmbs(s.ambulances); setHosps(s.hospitals);
      ambulancesRef.current = s.ambulances;
      hospitalsRef.current  = s.hospitals;
      setStats(st);
    } catch { addLog("Backend unreachable — retrying…","error"); }
  }, [addLog]);

  // Keep refs in sync with state (for WS callback closures)
  useEffect(() => { ambulancesRef.current = ambulances; }, [ambulances]);
  useEffect(() => { hospitalsRef.current  = hospitals;  }, [hospitals]);

  // Auto-enrich mission with full ambulance/hospital objects when state arrives
  useEffect(() => {
    if (!activeMission) return;
    const amb  = ambulances.find(a => a.id === activeMission.ambulance?.id);
    const hosp = hospitals.find(h => h.id === activeMission.hospital?.id);
    if (amb || hosp) {
      setMission(prev => prev ? {
        ...prev,
        ambulance: amb  ?? prev.ambulance,
        hospital:  hosp ?? prev.hospital,
      } : null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambulances, hospitals]);

  useEffect(() => {
    fetchState();
    let retryDelay = 1000;

    const connect = () => {
      setWsStatus("connecting");
      const ws = new WebSocket(WS);
      wsRef.current = ws;

      ws.onopen = () => { setWsStatus("online"); retryDelay = 1000; };
      ws.onclose = () => {
        setWsStatus("offline");
        setTimeout(connect, Math.min(retryDelay *= 1.5, 15000));
      };
      ws.onerror  = () => ws.close();

      ws.onmessage = e => {
        const { type, data } = JSON.parse(e.data);
        if (type === "PING") return;

        if (type === "SYSTEM_STATE") {
          setInc(data.incidents); setAmbs(data.ambulances); setHosps(data.hospitals);
          fetchState(); // also refresh stats
        } else if (type === "NEW_INCIDENT") {
          const { incident: inc, dispatch: d } = data;
          setInc(p => [inc, ...p.filter(x => x.id !== inc.id)]);
          setDispatch({ ...d, severity: inc.severity, confidence: inc.confidence, frames: inc.frames });
          setAlert({ ...inc, ambulance_id: d.ambulance_id, hospital_name: d.hospital_name,
                     eta_scene: d.eta_scene, eta_hospital: d.eta_hospital });
          addLog(`[ALERT] ${inc.id} — ${inc.severity?.toUpperCase()} · ${Math.round((inc.confidence||0)*100)}%`, "error");
          if (d.ambulance_id) {
            addLog(`Dispatched ${d.ambulance_id}. ETA ${Math.round(d.eta_scene||0)}m to scene.`, "success");
            addLog(`Reserved bed at ${d.hospital_name||d.hospital_id}.`, "success");

            // ── Boot Mission Theater immediately from dispatch data ──
            // Read ambulance/hospital from refs (synchronous, up-to-date)
            const amb  = ambulancesRef.current.find(a => a.id === d.ambulance_id)
                      || { id: d.ambulance_id, lat: 18.5204, lng: 73.8567 };
            const hosp = hospitalsRef.current.find(h => h.id === d.hospital_id)
                      || { id: d.hospital_id, name: d.hospital_name, level: 1 };
            setMission({
              incident:  { ...inc },
              ambulance: amb,
              hospital:  hosp,
              ambStatus: "En-route",
              startTime: Date.now(),
              etaScene:  d.eta_scene,
              etaHosp:   d.eta_hospital,
            });
            setView("mission");   // auto-switch to theater
          } else {
            addLog("⚠ No idle ambulances available!", "warn");
          }
          fetchState();
        } else if (type === "UPDATE_INCIDENT") {
          setInc(p => p.map(i => i.id === data.id ? { ...i, ...data } : i));
          addLog(`Updated ${data.id} → ${Math.round((data.confidence||0)*100)}% · ${data.severity}`, "warn");
        } else if (type === "AMBULANCE_UPDATE") {
          setAmbs(p => p.map(a => a.id === data.id ? { ...a, ...data } : a));
          addLog(`${data.id} → ${data.status}`, "info");
          // Advance mission phase
          setMission(prev => {
            if (!prev || prev.ambulance?.id !== data.id) return prev;
            return { ...prev, ambStatus: data.status };
          });
          fetchState();
        }
      };
    };
    connect();
    // Periodic stats refresh
    const statsInterval = setInterval(fetchState, 30000);
    return () => { wsRef.current?.close(); clearInterval(statsInterval); };
  }, [fetchState, addLog]);

  const handleSimulate = async (scenario) => {
    try {
      const r = await fetch(`${API}/api/simulate`, {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body: JSON.stringify({ scenario }),
      });
      const d = await r.json();
      addLog(`Simulation triggered: ${scenario} → ${d.incident_id || d.scenario}`, "warn");
    } catch {
      addLog("Simulation failed — backend unreachable", "error");
    }
  };

  const updateAmbStatus = async (id, status) => {
    await fetch(`${API}/api/ambulances/${id}/status`, {
      method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({ status }),
    });
    if (status === "Idle") setCredits(p => p + 150);
    addLog(`${id} marked ${status}`, "success");
    fetchState();
  };

  const updateBeds = async (id, delta) => {
    await fetch(`${API}/api/hospitals/${id}/beds`, {
      method:"POST", headers:{"Content-Type":"application/json"},
      body: JSON.stringify({ delta }),
    });
    addLog(`Hospital ${id} beds adjusted by ${delta > 0 ? "+" : ""}${delta}`, "info");
    fetchState();
  };

  const handleReset = async () => {
    await fetch(`${API}/api/reset`, { method:"POST" });
    addLog("System reset to initial state.", "success");
    fetchState();
  };

  return (
    <div className="ap-root">
      <AlertOverlay alert={alertData} onDismiss={() => setAlert(null)} />

      {/* ── Sidebar ── */}
      <aside className="ap-sidebar">
        <div className="ap-logo-area">
          <Link to="/" className="ap-logo-link">GoldenHour AI</Link>
          <span className="ap-pulse-dot" />
        </div>
        <div className="ap-nav-menu">
          {NAVS.map(n => (
            <div key={n.id}
              className={`ap-nav-item${view === n.id ? " active" : ""}`}
              onClick={() => setView(n.id)}>
              {n.label}
            </div>
          ))}
        </div>
        <div className="ap-sidebar-foot">
          <div className={`ap-ws-indicator ${wsStatus}`}>
            <span className="ap-ws-dot" />
            {wsStatus === "online" ? "CONNECTED" : wsStatus === "connecting" ? "CONNECTING…" : "OFFLINE"}
          </div>
          <div className="ap-sidebar-meta">VERSION: 2.0.0-beta</div>
          <button className="ap-reset-btn" onClick={handleReset}>⟳ Reset System</button>
        </div>
      </aside>

      {/* ── Main ── */}
      <div className="ap-main-wrap">
        <KpiBar stats={stats} />
        <main className="ap-main">
          {view === "mission" && (
            <MissionTheater
              mission={activeMission}
              onClear={() => setMission(null)}
            />
          )}
          {view === "dispatcher" && (
            <DispatcherView
              incidents={incidents} ambulances={ambulances} hospitals={hospitals}
              logs={logs} onClearLogs={() => setLogs([])}
              dispatch={dispatch} onSimulate={handleSimulate}
            />
          )}
          {view === "driver" && (
            <DriverView
              ambulances={ambulances} dispatch={dispatch}
              onAction={updateAmbStatus} credits={credits}
            />
          )}
          {view === "hospital" && (
            <HospitalView hospitals={hospitals} onUpdateBeds={updateBeds} />
          )}
          {view === "incidents" && <IncidentsView incidents={incidents} />}
          {view === "arch"     && <ArchView />}
        </main>
      </div>
    </div>
  );
}
