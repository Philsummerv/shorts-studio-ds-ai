@echo off
rem Double-click to open today's review page (starts it if it is not already running).
cd /d "%~dp0.."
set PYTHONIOENCODING=utf-8
python -u tools\pipeline.py serve --open
