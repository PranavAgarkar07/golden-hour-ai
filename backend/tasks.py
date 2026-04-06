import os
from celery import Celery
import time

REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379")
celery_app = Celery('golden_hour', broker=REDIS_URL)

@celery_app.task
def dispatch_ambulance(incident_id):
    """Simulate ambulance dispatch"""
    print(f"[DISPATCH] Ambulance dispatched for {incident_id}")
    time.sleep(5)
    print(f"[ARRIVED] Ambulance arrived for {incident_id}")
