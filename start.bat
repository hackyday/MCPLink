@echo off
cd /d "%~dp0"
title MCPLink Bridge
echo Starting MCPLink Bridge (based on ZeroScript Free v1.9.6)...
python bridge.py
if errorlevel 1 (
  echo.
  echo If python failed, try: py -3 bridge.py
  pause
)
