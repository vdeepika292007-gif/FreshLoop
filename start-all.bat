@echo off
echo ========================================================
echo   Starting FreshLoop Platform Services
echo ========================================================

echo Starting MongoDB...
start "FreshLoop - MongoDB" "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe" --dbpath "E:\FreshLoop\data\db" --bind_ip 127.0.0.1

timeout /t 2 /nobreak > nul

echo Starting Python Flask AI Service on port 5001...
start "FreshLoop - AI Service (Flask)" cmd /k "cd /d E:\FreshLoop && python ai-service/run.py"

echo Starting Node.js Backend API on port 4000...
start "FreshLoop - Backend API (Express)" cmd /k "cd /d E:\FreshLoop\backend && npm run dev"

timeout /t 2 /nobreak > nul

echo Starting React Vite Frontend...
start "FreshLoop - Frontend (Vite)" cmd /k "cd /d E:\FreshLoop\frontend && npm run dev"

echo.
echo All services launched!
echo Access the frontend at: http://localhost:5173 (or port shown in Frontend window)
echo Backend API health at:  http://localhost:4000/api/health
echo AI Service health at:   http://127.0.0.1:5001/api/v1/health
echo ========================================================
pause
