FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY backend/ .
# Since tasks.py and alerts.py, models.py are in working dir, uvicorn standard run.
CMD ["uvicorn", "app:app", "--host", "0.0.0.0", "--port", "8000"]
