@echo off
echo ===================================================
echo   कटिहार मंडल हिन्दी पुस्तकालय — Full-Stack Cloud Deployment
echo ===================================================
echo.
echo [1/3] Preparing build assets and serverless functions...
if not exist dist mkdir dist
xcopy /s /e /y static\* dist\static\ >nul
xcopy /s /e /y functions\* dist\functions\ >nul
copy /y static\index.html dist\index.html >nul
copy /y wrangler.toml dist\wrangler.toml >nul

echo [2/3] Uploading Frontend and Edge API to Cloudflare...
call npx.cmd wrangler pages deploy dist --project-name hindi-library --commit-dirty=true

echo.
echo ===================================================
echo   🎉 डिप्लॉयमेंट सफल रहा!
echo   आपकी वेबसाइट इंटरनेट पर यहाँ लाइव है:
echo   https://hindi-library.pages.dev
echo ===================================================
pause
