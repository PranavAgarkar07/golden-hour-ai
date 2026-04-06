from sqlalchemy.ext.declarative import declarative_base
from sqlalchemy import Column, String, Float, DateTime, Integer, Text
from datetime import datetime

Base = declarative_base()

class Incident(Base):
    __tablename__ = "incidents"
    id                = Column(String,  primary_key=True)
    timestamp         = Column(DateTime, default=datetime.utcnow)
    confidence        = Column(Float,  default=0.0)
    status            = Column(String, default="detected")
    severity          = Column(String, default="medium")    # low/medium/high/critical
    location_lat      = Column(Float,  nullable=True)
    location_lng      = Column(Float,  nullable=True)
    frames_detected   = Column(Integer, default=1)
    eta_minutes       = Column(Float,  nullable=True)
    camera_id         = Column(String, nullable=True)
    scenario_type     = Column(String, nullable=True)       # highway/severe/pedestrian/multi
    frame_b64         = Column(Text,   nullable=True)       # base64 JPEG snapshot of accident frame

class Ambulance(Base):
    __tablename__ = "ambulances"
    id                   = Column(String, primary_key=True)
    lat                  = Column(Float)
    lng                  = Column(Float)
    status               = Column(String, default="Idle")   # Idle/En-route/On-scene/Transporting
    assigned_incident_id = Column(String, nullable=True)
    assigned_hospital_id = Column(String, nullable=True)
    speed_kmh            = Column(Float,  default=60.0)

class Hospital(Base):
    __tablename__ = "hospitals"
    id             = Column(String, primary_key=True)
    name           = Column(String)
    lat            = Column(Float)
    lng            = Column(Float)
    total_beds     = Column(Float)
    beds_available = Column(Float)
    level          = Column(Integer, default=1)             # trauma level 1-3
