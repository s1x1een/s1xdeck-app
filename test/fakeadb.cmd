@echo off
rem Stands in for adb in test/deck.js: two phones, one of them still asks. Remembers what it was told.
if "%1"=="track-devices" goto track
echo %* >> "%USERPROFILE%\adb.txt"
exit /b 0
:track
rem 0x6E = the two lines below without the first four characters, each with its line break
echo 006Eserial1 device product:x model:SM_G900F device:y transport_id:1
echo serial2 unauthorized usb:1-1 transport_id:2
ping -n 600 127.0.0.1 >nul
