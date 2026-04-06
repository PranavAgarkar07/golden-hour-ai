@echo off
:: ═══════════════════════════════════════════════════════════════════════════════
::  GoldenHour AI — Windows Setup Launcher
::  Just double-click this file OR run it in Command Prompt
::  It will launch the PowerShell setup script automatically
:: ═══════════════════════════════════════════════════════════════════════════════

echo.
echo  ============================================================
echo    GoldenHour AI - Windows Setup
echo  ============================================================
echo.

:: Check if PowerShell is available
where powershell >nul 2>&1
if %ERRORLEVEL% NEQ 0 (
    echo  [ERROR] PowerShell not found. Please install it from:
    echo  https://learn.microsoft.com/en-us/powershell/scripting/install/installing-powershell
    pause
    exit /b 1
)

echo  Launching setup script via PowerShell...
echo  (If you see a security warning, click "Open" or "Yes")
echo.

:: Run the PowerShell setup script in the same directory
powershell -ExecutionPolicy Bypass -NoExit -File "%~dp0setup.ps1"

if %ERRORLEVEL% NEQ 0 (
    echo.
    echo  [ERROR] Setup failed. See messages above.
    pause
    exit /b 1
)

pause
