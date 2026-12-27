@echo off
rem Sunday 11:00: pull YouTube + Instagram numbers, every second Sunday the similar creators too, then the agents:
rem   creator-researcher (only when the competitor numbers were just pulled): hook and payoff patterns -> insights\hooks.md proposals
rem   content-analyst: insights\brief.md, proposed experiments. Both only propose; the owner approves.
cd /d "%~dp0.."
if not exist log mkdir log
set PYTHONIOENCODING=utf-8
echo ===== %date% %time% >> log\analytics_task.log
python -u tools\content_stats.py >> log\analytics_task.log 2>&1
python -u tools\competitor_stats.py --if-due > build\competitor_run.txt 2>&1
type build\competitor_run.txt >> log\analytics_task.log
findstr /c:"not due" build\competitor_run.txt >nul || claude -p "Scheduled run: the competitor numbers were pulled a minute ago (insights/competitors/latest.csv). Do your full research pass as your instructions say." --agent creator-researcher --permission-mode acceptEdits --allowedTools "Read" "Write" "Edit" "Glob" "Grep" "WebSearch" "WebFetch" >> log\analytics_task.log 2>&1
claude -p "Scheduled weekly run: the stats were refreshed a minute ago (insights/content_stats.csv), so do not re-run the collectors. Do the full weekly analysis and write the brief, the proposed experiments, the experiment log and the weekly copy, as your instructions say." --agent content-analyst --permission-mode acceptEdits --allowedTools "Read" "Write" "Edit" "Glob" "Grep" >> log\analytics_task.log 2>&1
echo ===== done %date% %time% >> log\analytics_task.log
