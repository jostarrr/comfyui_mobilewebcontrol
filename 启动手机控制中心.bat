@echo off
title ComfyUI Mobile Hub
cd /d "%~dp0"
echo Starting ComfyUI Mobile Hub on port 8788...
node src\server.js
pause
