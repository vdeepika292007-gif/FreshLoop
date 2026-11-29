Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "  Starting FreshLoop Platform Services (PowerShell)" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan

# 1. MongoDB
Write-Host "1. Launching MongoDB Daemon..." -ForegroundColor Green
Start-Process -FilePath "C:\Program Files\MongoDB\Server\9.0\bin\mongod.exe" -ArgumentList '--dbpath "E:\FreshLoop\data\db" --bind_ip 127.0.0.1' -WindowStyle Minimized

Start-Sleep -Seconds 2

# 2. Flask AI Service
Write-Host "2. Launching Python Flask AI Service (Port 5001)..." -ForegroundColor Green
Start-Process powershell -ArgumentList '-NoExit', '-Command', 'cd E:\FreshLoop; python ai-service/run.py'

# 3. Node.js Backend API
Write-Host "3. Launching Node.js Express API (Port 4000)..." -ForegroundColor Green
Start-Process powershell -ArgumentList '-NoExit', '-Command', 'cd E:\FreshLoop\backend; npm run dev'

Start-Sleep -Seconds 2

# 4. React Vite Frontend
Write-Host "4. Launching React Vite Frontend..." -ForegroundColor Green
Start-Process powershell -ArgumentList '-NoExit', '-Command', 'cd E:\FreshLoop\frontend; npm run dev'

Write-Host "All services initiated in separate windows!" -ForegroundColor Cyan
Write-Host "Backend API:  http://localhost:4000/api/health" -ForegroundColor Yellow
Write-Host "Frontend App: http://localhost:5173 (or port assigned by Vite)" -ForegroundColor Yellow
