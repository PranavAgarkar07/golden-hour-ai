#!/usr/bin/env bash
# GoldenHour AI — Start all services
# Usage: ./start.sh
set -e

PROJECT="$(cd "$(dirname "$0")" && pwd)"

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  GoldenHour AI — Starting System"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"

# Kill anything on 8000 / 5173
echo "→ Clearing old processes..."
fuser -k 8000/tcp 2>/dev/null || true
fuser -k 5173/tcp 2>/dev/null || true
sleep 1

# Start backend
echo "→ Starting FastAPI backend on :8000 ..."
cd "$PROJECT/backend"
rm -f golden_hour.db
uv run python app.py &
BACKEND_PID=$!
echo "  Backend PID: $BACKEND_PID"
sleep 3

# Verify backend
if curl -s http://localhost:8000/ > /dev/null; then
  echo "  ✓ Backend online"
else
  echo "  ✗ Backend failed to start — check uv / dependencies"
  exit 1
fi

# Start frontend
echo "→ Starting Vite dev server on :5173 ..."
cd "$PROJECT/frontend"
npm run dev &
FRONTEND_PID=$!
echo "  Frontend PID: $FRONTEND_PID"
sleep 2

echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "  ✓ System running"
echo "  Frontend : http://localhost:5173"
echo "  Backend  : http://localhost:8000"
echo "  API Docs : http://localhost:8000/docs"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo ""
echo "  Simulate: cd $PROJECT && python detector/detect.py --simulate near_goldenhour"
echo "  Stop    : fuser -k 8000/tcp 5173/tcp"
echo ""

# Wait for either process to exit
wait $BACKEND_PID $FRONTEND_PID
