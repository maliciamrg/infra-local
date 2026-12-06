#!/usr/bin/env bash
# Verification script for Home Lab Manager

set -euo pipefail

cd "$(dirname -- "${BASH_SOURCE[0]}")"

echo "🏠 Verifying Home Lab Manager Setup..."
echo ""

ISSUES=0

# Check required files
echo "📋 Checking file structure..."
REQUIRED_FILES=(
  "api/server.js"
  "ui/src/App.jsx"
  "ui/src/main.jsx"
  "ui/src/index.css"
  "ui/src/components/Dashboard.jsx"
  "ui/src/components/TestRunner.jsx"
  "ui/src/components/CommandConsole.jsx"
  "ui/vite.config.js"
  "ui/index.html"
  "tests/e2e.spec.js"
  "playwright.config.js"
  "package.json"
  "ui/package.json"
  "MANAGER.md"
  "AGENTS.md"
  ".env.example"
)

for file in "${REQUIRED_FILES[@]}"; do
  if [ -f "$file" ]; then
    echo "✅ $file"
  else
    echo "❌ $file (missing)"
    ISSUES=$((ISSUES + 1))
  fi
done

echo ""
echo "🔧 Checking dependencies..."

# Check Node.js
if command -v node &> /dev/null; then
  NODE_VERSION=$(node --version)
  NODE_MAJOR=$(echo $NODE_VERSION | cut -d'v' -f2 | cut -d'.' -f1)
  if [ "$NODE_MAJOR" -ge 18 ]; then
    echo "✅ Node.js $NODE_VERSION"
  else
    echo "❌ Node.js $NODE_VERSION (need 18+)"
    ISSUES=$((ISSUES + 1))
  fi
else
  echo "❌ Node.js not installed"
  ISSUES=$((ISSUES + 1))
fi

# Check Docker
if command -v docker &> /dev/null; then
  echo "✅ Docker installed"
else
  echo "❌ Docker not installed"
  ISSUES=$((ISSUES + 1))
fi

# Check Docker Compose
if docker compose version &> /dev/null; then
  echo "✅ Docker Compose installed"
else
  echo "❌ Docker Compose not working"
  ISSUES=$((ISSUES + 1))
fi

echo ""
echo "📦 Checking Node packages..."

if [ -d "node_modules" ]; then
  echo "✅ Root dependencies installed"
else
  echo "⚠️  Root node_modules missing (run: npm install)"
fi

if [ -d "ui/node_modules" ]; then
  echo "✅ UI dependencies installed"
else
  echo "⚠️  UI node_modules missing (run: cd ui && npm install)"
fi

if [ -d "ui/dist" ]; then
  echo "✅ UI built"
else
  echo "⚠️  UI not built (run: npm run ui:build)"
fi

echo ""
echo "🐳 Checking Docker applications..."

REQUIRED_COMPOSE=(
  "docker/frigate/compose.yml"
  "docker/ollama/compose.yml"
  "docker/paperless/compose.yml"
)

for compose in "${REQUIRED_COMPOSE[@]}"; do
  if [ -f "$compose" ]; then
    APP=$(basename $(dirname "$compose"))
    if docker compose -f "$compose" config > /dev/null 2>&1; then
      echo "✅ $APP (valid)"
    else
      echo "❌ $APP (invalid compose)"
      ISSUES=$((ISSUES + 1))
    fi
  fi
done

echo ""
echo "📝 Checking configuration..."

if [ -f ".env" ]; then
  echo "✅ .env file exists"
else
  echo "⚠️  .env file missing (copy from .env.example)"
fi

echo ""
if [ $ISSUES -eq 0 ]; then
  echo "✅ All checks passed! Ready to start."
  echo ""
  echo "To start: ./start.sh (or start.bat on Windows)"
  echo "Dashboard: http://localhost:3000"
else
  echo "❌ Found $ISSUES issues. Please fix them before starting."
  exit 1
fi
