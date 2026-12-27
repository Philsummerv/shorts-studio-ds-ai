@echo off
rem Scheduled at each slot: uploads the next built, not-rejected short that is due. Output goes to log\post_task.log.
cd /d "%~dp0.."
if not exist log mkdir log
set PYTHONIOENCODING=utf-8
python -u tools\pipeline.py post-due >> log\post_task.log 2>&1
