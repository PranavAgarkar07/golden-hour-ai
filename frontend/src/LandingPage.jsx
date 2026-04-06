import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";

/* ── Counter animation hook ─────────────────────────────── */
function useCounter(target, duration = 1500) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      obs.unobserve(el);
      const frames = Math.round(duration / (1000 / 60));
      let f = 0;
      const tick = () => {
        f++;
        el.innerText = Math.ceil(target * (1 - Math.pow(1 - f / frames, 3))).toLocaleString();
        if (f < frames) requestAnimationFrame(tick);
        else el.innerText = target.toLocaleString();
      };
      tick();
    }, { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [target, duration]);
  return ref;
}

/* ── Progress bar hook ───────────────────────────────────── */
function useProgressBar(width) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      el.style.width = width;
      obs.unobserve(el);
    }, { threshold: 0.5 });
    obs.observe(el);
    return () => obs.disconnect();
  }, [width]);
  return ref;
}

/* ── Fade-up hook ────────────────────────────────────────── */
function useFadeUp() {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      el.classList.add("visible");
      obs.unobserve(el);
    }, { threshold: 0.1 });
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return ref;
}



/* ── Main LandingPage component ──────────────────────────── */
export default function LandingPage() {
  /* cursor */
  const dotRef  = useRef(null);
  const ringRef = useRef(null);

  useEffect(() => {
    const dot  = dotRef.current;
    const ring = ringRef.current;
    if (!dot || !ring) return;

    const onMove = e => {
      const x = e.clientX, y = e.clientY;
      dot.style.transform  = `translate(calc(${x}px - 50%), calc(${y}px - 50%))`;
      ring.style.transform = `translate(calc(${x}px - 50%), calc(${y}px - 50%))`;
    };
    document.addEventListener("mousemove", onMove);

    const targets = document.querySelectorAll("a, button");
    targets.forEach(el => {
      el.addEventListener("mouseenter", () => document.body.classList.add("cursor-hover"));
      el.addEventListener("mouseleave", () => document.body.classList.remove("cursor-hover"));
    });
    return () => document.removeEventListener("mousemove", onMove);
  }, []);

  /* section fade-ups */
  const fHero   = useFadeUp(); const fHeroP   = useFadeUp(); const fHeroA   = useFadeUp();
  const fStats  = useFadeUp();
  const fProb   = useFadeUp(); const fProbG   = useFadeUp();
  const fGold   = useFadeUp();
  const fSol    = useFadeUp();
  const fFeat   = useFadeUp();
  const fStack  = useFadeUp();
  const fArch   = useFadeUp(); const fArchD   = useFadeUp();
  const fImpact = useFadeUp();

  const fConc   = useFadeUp(); const fConcA   = useFadeUp();

  /* counters */
  const cLives    = useCounter(150000);
  const cResponse = useCounter(8);
  const cSurvival = useCounter(85);
  const cAI       = useCounter(2);

  /* progress bars */
  const bar85 = useProgressBar("85%");
  const bar32 = useProgressBar("32%");

  return (
    <div className="lp-root">
      {/* grain + cursor */}
      <div className="lp-grain" />
      <div className="lp-cursor-dot"  ref={dotRef} />
      <div className="lp-cursor-ring" ref={ringRef} />

      {/* ── NAV ── */}
      <nav className="lp-nav" id="navbar">
        <div className="lp-container lp-nav-inner">
          <a href="#" className="lp-logo">GoldenHour AI <span className="lp-pulse-dot" /></a>
          <div className="lp-nav-links">
            <a href="#problem">Problem</a>
            <a href="#solution">Solution</a>
            <a href="#features">Features</a>
            <a href="#impact">Impact</a>
          </div>
          <Link to="/dashboard" className="lp-btn lp-btn-primary">Launch Dashboard</Link>
        </div>
      </nav>

      {/* ── HERO ── */}
      <section id="hero" className="lp-hero">
        <div className="lp-container lp-hero-content">
          <h1 className="lp-fade-up" ref={fHero}>GOLDEN <span className="lp-text-red">HOUR</span> AI</h1>
          <p className="lp-fade-up lp-delay-1" ref={fHeroP}>
            Autonomous Emergency Response Agent — detecting accidents, dispatching ambulances,
            and routing through traffic in real time.
          </p>
          <div className="lp-hero-actions lp-fade-up lp-delay-2" ref={fHeroA}>
            <a href="#solution" className="lp-btn lp-btn-primary">See How It Works</a>
            <a href="#demo"     className="lp-btn lp-btn-outline">Live Demo</a>
          </div>
        </div>
        <div className="lp-container lp-hero-stats lp-fade-up lp-delay-3" ref={fStats}>
          {[
            { ref: cLives,    suffix: "+", label: "Lives lost yearly due to delayed response" },
            { ref: cResponse, suffix: "m", label: "Average response reduction" },
            { ref: cSurvival, suffix: "%", label: "Survival rate in Golden Hour" },
            { ref: cAI,       suffix: "s", label: "AI detection time" },
          ].map(({ ref, suffix, label }) => (
            <div key={label} className="lp-stat-card">
              <div className="lp-stat-num-wrap">
                <h2 ref={ref}>0</h2><span>{suffix}</span>
              </div>
              <p>{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* ── PROBLEM ── */}
      <section id="problem" className="lp-section lp-section-dark">
        <div className="lp-container">
          <div className="lp-fade-up" ref={fProb}>
            <span className="lp-section-label mono">01 — Problem</span>
            <h2 className="lp-section-title">Why Emergency Response Fails</h2>
          </div>
          <div className="lp-problem-grid lp-fade-up" ref={fProbG}>
            {[
              { icon: "🚑", title: "Ambulances Arrive Late",         body: "In congested cities, ambulances often take over 20+ minutes, easily missing critical survival windows." },
              { icon: "📞", title: "Emergency Calls Are Delayed",    body: "Bystander shock, miscommunication, and manual call center routing add massive latency to dispatches." },
              { icon: "🏥", title: "Hospital Bed Unavailability",    body: "Ambulances frequently arrive at hospitals only to be turned away due to a lack of ICU or trauma beds." },
              { icon: "🚦", title: "Traffic Blocks Emergency Vehicles", body: "Without integrated traffic light preemption, ambulances get stuck at intersections, losing precious seconds." },
            ].map(c => (
              <div key={c.title} className="lp-problem-card">
                <h3>{c.icon} {c.title}</h3>
                <p>{c.body}</p>
              </div>
            ))}
          </div>
          <div className="lp-golden-box lp-fade-up" ref={fGold}>
            <h3>⏱ THE GOLDEN HOUR</h3>
            <p className="lp-golden-text">
              The critical timeframe of 60 minutes following a traumatic injury. Receiving definitive
              medical care within this window exponentially increases the chances of survival.
            </p>
            <div className="lp-progress-wrap">
              <label><span>Survival with immediate care</span><span>85%</span></label>
              <div className="lp-progress-bar"><div className="lp-progress-fill lp-fill-gold" ref={bar85} /></div>
            </div>
            <div className="lp-progress-wrap">
              <label><span>Survival if delayed &gt; 1 hour</span><span>32%</span></label>
              <div className="lp-progress-bar"><div className="lp-progress-fill lp-fill-gray" ref={bar32} /></div>
            </div>
          </div>
        </div>
      </section>

      {/* ── SOLUTION ── */}
      <section id="solution" className="lp-section">
        <div className="lp-container">
          <div className="lp-fade-up" ref={fSol}>
            <span className="lp-section-label mono">02 — Solution</span>
            <h2 className="lp-section-title">How GoldenHour AI Works</h2>
          </div>
          <div className="lp-step-flow">
            {[
              { n:"01", icon:"📹", title:"Accident Detected",   body:"CCTV feeds and smart city sensors are instantly analyzed via state-of-the-art Computer Vision models." },
              { n:"02", icon:"🤖", title:"AI Classification",   body:"Events are scored for severity in milliseconds. False positives are heavily filtered out by the engine." },
              { n:"03", icon:"📡", title:"Alert Dispatched",    body:"Emergency services are notified automatically without human dial-in, bypassing manual switchboards." },
              { n:"04", icon:"🚑", title:"Ambulance Assigned",  body:"The system geolocates and dispatches the nearest active GPS unit directly to the trauma zone." },
              { n:"05", icon:"🏥", title:"Hospital Selected",   body:"Live databases are queried to ensure the assigned trauma center actually has capacity upon arrival." },
              { n:"06", icon:"🗺️", title:"Fastest Route",       body:"Traffic APIs map the fastest path while automated signal preemption clears intersections ahead of time." },
            ].map(s => (
              <div key={s.n} className="lp-step-card">
                <span className="lp-step-number">{s.n}</span>
                <h3>{s.icon} {s.title}</h3>
                <p>{s.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FEATURES ── */}
      <section id="features" className="lp-section">
        <div className="lp-container">
          <div className="lp-fade-up" ref={fFeat}>
            <span className="lp-section-label mono">03 — Features</span>
            <h2 className="lp-section-title">Engineering The Pipeline</h2>
          </div>
          <div className="lp-features-grid">
            <div className="lp-feature-card lp-feature-hero">
              <h3>🎯 AI Accident Detection Engine</h3>
              <p>Powered by fine-tuned YOLOv8 models running on the edge. It observes high-risk intersections and highways, identifying vehicular collisions and pedestrian impacts in less than 2 seconds, entirely autonomously.</p>
            </div>
            {[
              { title:"🚑 Smart Ambulance Dispatch",  body:"Algorithmic nearest-neighbor dispatching removes human subjectivity. Units receive push notifications via our dedicated React Native responder app." },
              { title:"🏥 Hospital Bed Tracking",     body:"Real-time synchronization using WebSockets and Redis ensures ambulances are never routed to overloaded emergency rooms." },
              { title:"🛣️ Traffic Route Optimization", body:"Integration with Google Maps API and smart-city grid systems actively recalculates routes to avoid dynamic blockages." },
              { title:"🔔 Automatic Alerts",          body:"Sends immediate incident dossiers containing GPS coordinates, severity estimates, and snapshot imagery directly to centralized command grids." },
            ].map(f => (
              <div key={f.title} className="lp-feature-card">
                <h3>{f.title}</h3><p>{f.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── STACK ── */}
      <section id="stack" className="lp-section lp-section-alt">
        <div className="lp-container lp-fade-up" ref={fStack}>
          <span className="lp-section-label mono" style={{ textAlign:"center", display:"block" }}>04 — Stack</span>
          <div className="lp-pill-grid">
            {[
              ["Python","Backend"], ["YOLOv8","Computer Vision"], ["TensorFlow","ML Classification"],
              ["FastAPI","API Layer"], ["GCP","Infrastructure"], ["Google Maps API","Routing"],
              ["Redis","Real-time DB"], ["WebSockets","Live Updates"], ["PostgreSQL","Database"],
              ["React Native","Responder App"],
            ].map(([name, cat]) => (
              <div key={name} className="lp-pill">
                <span className="lp-pill-name">{name}</span>
                <span className="lp-pill-cat">{cat}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── ARCHITECTURE ── */}
      <section id="architecture" className="lp-section">
        <div className="lp-container">
          <div className="lp-fade-up" ref={fArch}>
            <span className="lp-section-label mono">05 — Architecture</span>
            <h2 className="lp-section-title">System Topology</h2>
          </div>
          <div className="lp-arch-diagram lp-fade-up lp-delay-1" ref={fArchD}>
            <div className="lp-arch-row">
              <div className="lp-arch-box">Sensors/CCTV</div>
              <div className="lp-arch-box">CV Detection Model</div>
              <div className="lp-arch-box lp-arch-highlight">Main AI Agent (FastAPI)</div>
            </div>
            <div className="lp-arch-arrow-wrapper">
              <div className="lp-arch-arrow-line" />
              <div className="lp-arch-arrow">▼ Real-time data flows to coordination layer ▼</div>
            </div>
            <div className="lp-arch-row">
              <div className="lp-arch-box">Ambulance Dispatch App</div>
              <div className="lp-arch-box">Hospital Registry DB</div>
              <div className="lp-arch-box">Traffic Control Grid</div>
            </div>
          </div>
        </div>
      </section>

      {/* ── IMPACT ── */}
      <section id="impact" className="lp-section">
        <div className="lp-container">
          <div className="lp-fade-up" ref={fImpact}>
            <span className="lp-section-label mono">06 — Impact</span>
            <h2 className="lp-section-title">Measurable Outcomes</h2>
          </div>
          <div className="lp-impact-grid">
            <div className="lp-impact-card"><h2 className="lp-text-red">40<span style={{fontSize:"3rem"}}>%</span></h2><p>Faster Response</p></div>
            <div className="lp-impact-card"><h2 className="lp-text-amber">2<span style={{fontSize:"3rem"}}>x</span></h2><p>Survival Odds</p></div>
            <div className="lp-impact-card"><h2 className="lp-text-gold">∞</h2><p>Scalable Grid</p></div>
            <div className="lp-impact-card"><h2>0</h2><p>Human Bottleneck</p></div>
          </div>
        </div>
      </section>



      {/* ── CONCLUSION ── */}
      <section id="conclusion" className="lp-conclusion">
        <div className="lp-container">
          <h2 className="lp-fade-up" ref={fConc}>Every Second <span className="lp-text-red">Matters</span></h2>
          <div className="lp-conclusion-actions lp-fade-up lp-delay-1" ref={fConcA}>
            <Link to="/dashboard" className="lp-btn lp-btn-primary">Launch Dashboard</Link>
            <a href="#" className="lp-btn lp-btn-outline">Download Presentation</a>
          </div>
        </div>
      </section>

      {/* ── FOOTER ── */}
      <footer className="lp-footer">
        <div className="lp-container lp-footer-inner">
          <div className="lp-footer-logo">GoldenHour AI</div>
          <div>Built by Team GoldenHour · WIT Solapur · AI Hackathon 2025</div>
          <div>&copy; 2026 GoldenHour AI. All rights reserved.</div>
        </div>
      </footer>
    </div>
  );
}
