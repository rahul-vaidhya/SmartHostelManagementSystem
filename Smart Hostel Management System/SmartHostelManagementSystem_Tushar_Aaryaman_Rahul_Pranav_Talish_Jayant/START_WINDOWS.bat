@echo off
title Smart Hostel Management System
color 0A

echo =====================================================
echo   Smart Hostel Management System
echo   Starting server...
echo =====================================================
echo.

echo MySQL connection
set /p DB_USER=MySQL username [root]: 
if "%DB_USER%"=="" set DB_USER=root
set /p DB_PASSWORD=MySQL password for %DB_USER% (leave blank if none): 
set /p DB_NAME=Database name [hosteldb]: 
if "%DB_NAME%"=="" set DB_NAME=hosteldb
echo.

:: Check if Node.js is installed
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed!
    echo Please download and install Node.js from https://nodejs.org
    echo Choose the LTS version.
    echo.
    pause
    exit
)

:: Install dependencies if node_modules doesn't exist
if not exist "node_modules\" (
    echo Installing dependencies for the first time...
    echo This needs internet and takes about 1 minute.
    echo.
    npm install
    if errorlevel 1 (
        echo ERROR: npm install failed. Check your internet connection.
        pause
        exit
    )
    echo.
    echo Dependencies installed successfully!
    echo.
)

echo Server starting on http://localhost:3000
echo MySQL database: %DB_NAME% as %DB_USER%
echo.
echo IMPORTANT: Keep this window open while using the app.
echo            Closing this window will stop the server.
echo.
echo Opening browser in 3 seconds...
timeout /t 3 /nobreak >nul
start "" "http://localhost:3000"

:: Start the server
node server/index.js

pause
