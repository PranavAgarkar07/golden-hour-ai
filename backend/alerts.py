import os
from twilio.rest import Client

TWILIO_ACCOUNT_SID = os.getenv('TWILIO_ACCOUNT_SID')
TWILIO_AUTH_TOKEN = os.getenv('TWILIO_AUTH_TOKEN')
TWILIO_PHONE = os.getenv('TWILIO_PHONE')
EMERGENCY_CONTACT = os.getenv('EMERGENCY_CONTACT', '+1234567890')

def send_sms_alert(incident_id, phone_number=None):
    """Send SMS alert to emergency contact"""
    if not TWILIO_ACCOUNT_SID or not TWILIO_AUTH_TOKEN:  # Demo mode - just print
        print(f"[SMS] {incident_id}: Accident detected! Dispatch en route.")
        return None
    
    try:
        client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
        message = client.messages.create(
            body=f"GoldenHour Alert: {incident_id} - Accident detected!",
            from_=TWILIO_PHONE,
            to=phone_number or EMERGENCY_CONTACT
        )
        return message.sid
    except Exception as e:
        print(f"[SMS ERROR] Failed to send SMS: {e}")
        return None
