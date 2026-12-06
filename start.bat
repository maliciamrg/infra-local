@echo off
REM Start the Home Lab Manager on Windows
REM This script starts the backend API and web UI

echo 🏠 Starting Home Lab Manager...
echo.
echo Prerequisites check:

REM Check for Node.js
where node >nul 2>nul
if errorlevel 1 (
  echo ❌ Node.js not installed. Please install Node.js 18+ from https://nodejs.org
  exit /b 1
)
for /f "tokens=*" %%i in ('node --version') do echo ✅ Node.js %%i

REM Check for Docker
where docker >nul 2>nul
if errorlevel 1 (
  echo ❌ Docker not installed. Please install Docker Desktop
  exit /b 1
)
echo ✅ Docker installed

REM Check for Docker Compose
docker compose version >nul 2>nul
if errorlevel 1 (
  echo ❌ Docker Compose not installed or not working
  exit /b 1
)
echo ✅ Docker Compose installed

echo.
echo Installing dependencies...
call npm install --silent

echo.
echo Building UI...
cd ui
call npm install --silent
call npm run build
cd ..

echo.
echo 🚀 Starting services...
echo.
echo 📊 Dashboard:   http://localhost:3000
echo 📝 API Server:  http://localhost:3000/api
echo 🔌 WebSocket:   ws://localhost:3000
echo.
echo Press Ctrl+C to stop the server
echo.

REM Start the API server
call npm run api:start
