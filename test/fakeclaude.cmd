@echo off
rem Stands in for the "claude" command in test/neu.js: writes a chat file the way Claude Code does. Uses no quota.
set folder=%USERPROFILE%\.claude\projects\s1xdeck-test
if "%1"=="agents" (
  if exist "%folder%\offen.json" (type "%folder%\offen.json") else echo []
  exit /b 0
)
more >"%folder%\eingabe.txt"
echo.>>"%folder%\eingabe.txt"
set /p text=<"%folder%\eingabe.txt"
set id=%3
if "%9"=="--fork-session" set id=22222222-2222-4222-8222-222222222222
set file=%folder%\%id%.jsonl
if not "%id%"=="%3" copy "%folder%\%3.jsonl" "%file%" >nul
echo {"type":"system","session_id":"%id%"}
ping -n 3 127.0.0.1 >nul
>>"%file%" echo {"type":"user","message":{"content":"%text%"}}
>>"%file%" echo {"type":"assistant","message":{"stop_reason":"tool_use","content":[{"type":"tool_use","id":"b","name":"WebFetch","input":{"url":"http://localhost:3000"}}]}}
ping -n 4 127.0.0.1 >nul
>>"%file%" echo {"type":"user","message":{"content":[{"type":"tool_result","tool_use_id":"b"}]}}
>>"%file%" echo {"type":"assistant","message":{"stop_reason":"end_turn","content":[{"type":"text","text":"Erledigt."}]}}
