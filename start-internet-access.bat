@echo off
echo =========================================================
echo   कटिहार मंडल हिन्दी पुस्तकालय — इंटरनेट लाइव एक्सेस (Public Tunnel)
echo =========================================================
echo.
echo [1/2] लोकल सर्वर (Port 3000) की जाँच की जा रही है...
start /b node server.js >nul 2>&1
timeout /t 2 /nobreak >nul
echo.
echo [2/2] सुरक्षित इंटरनेट लिंक (Public Live URL) बनाया जा रहा है...
echo कृपया प्रतीक्षा करें, नीचे आपको इंटरनेट लिंक (https://....lhr.life) दिखाई देगा:
echo =========================================================
ssh -o StrictHostKeyChecking=no -R 80:localhost:3000 nokey@localhost.run
pause
