@echo off
rem 8:00 am scheduled run: research + fact check. No review page (owner, 2026-12-24: they only use the .md files).
cd /d "%~dp0.."
if not exist log mkdir log
set PYTHONIOENCODING=utf-8
python -u tools\pipeline.py morning >> log\morning_task.log 2>&1
rem Saved reels from inbox\reels.txt: analysed, notes written to the inbox notes folder
python -u tools\reels.py run >> log\morning_task.log 2>&1
