@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Install the dependencies using the steps in README.md first.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" scripts\serve.py
if errorlevel 1 pause
