@echo off
chcp 65001 >nul
cd /d "%~dp0"

set "PY=%~dp0runtime\python\python.exe"
if not exist "%PY%" (
  echo ============================================================
  echo  Runtime not found.
  echo  First run: double-click 构建（首次运行必须）.bat
  echo ============================================================
  pause
  exit /b 1
)

set "PYTHONUTF8=1"
set "PYTHONIOENCODING=utf-8"
"%PY%" -m app.main
if errorlevel 1 pause
