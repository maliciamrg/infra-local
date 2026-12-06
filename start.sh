#!/bin/bash
# Start the Home Lab Manager
# This script starts the backend API and web UI

set -euo pipefail

cd "$(dirname -- "${BASH_SOURCE[0]}")"

echo "🏠 Starting Home Lab Manager..."
echo ""
echo "Prerequisites check:"

# Check for Node.js
if ! command -v node &> /dev/null; then
  echo "❌ Node.js not installed. Please install Node.js 18+ from https://nodejs.org"
  exit 1
fi
echo "✅ Node.js $(node --version)"

# Check for Docker
if ! command -v docker &> /dev/null; then
  echo "❌ Docker not installed. Please install Docker Desktop"
  exit 1
fi
echo "✅ Docker installed"

# Check for Docker Compose
if ! docker compose version &> /dev/null; then
  echo "❌ Docker Compose not installed or not working"
  exit 1
fi
echo "✅ Docker Compose installed"

echo ""
echo "Installing dependencies..."
npm install --silent

echo ""
echo "Building UI..."
cd ui
npm install --silent
npm run build
cd ..

echo ""
echo "🚀 Starting services..."
echo ""
echo "📊 Dashboard:   http://localhost:3000"
echo "📝 API Server:  http://localhost:3000/api"
echo "🔌 WebSocket:   ws://localhost:3000"
echo ""
echo "Press Ctrl+C to stop the server"
echo ""

# Start the API server
npm run api:start
