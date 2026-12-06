#!/usr/bin/env bash
# Quick test of the Home Lab Manager setup

set -euo pipefail

cd "$(dirname -- "${BASH_SOURCE[0]}")"

echo "🧪 Quick Test of Home Lab Manager"
echo ""

# Test 1: Check if API can start
echo "Test 1: Starting API server in background..."
timeout 10 npm run api:start &
API_PID=$!
sleep 2

# Test 2: Check if API is responding
echo "Test 2: Checking API status endpoint..."
if curl -s http://localhost:3000/api/status > /dev/null 2>&1; then
  echo "✅ API is responding"
else
  echo "❌ API is not responding"
  kill $API_PID 2>/dev/null || true
  exit 1
fi

# Test 3: Check if status returns correct format
echo "Test 3: Checking API response format..."
RESPONSE=$(curl -s http://localhost:3000/api/status)
if echo "$RESPONSE" | grep -q "frigate"; then
  echo "✅ API returns correct format"
else
  echo "❌ API response format is incorrect"
  kill $API_PID 2>/dev/null || true
  exit 1
fi

# Cleanup
kill $API_PID 2>/dev/null || true

echo ""
echo "✅ All quick tests passed!"
echo ""
echo "To start the full application:"
echo "  ./start.sh (Linux/macOS)"
echo "  start.bat (Windows)"
