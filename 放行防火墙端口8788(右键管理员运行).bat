@echo off
echo Adding Windows Firewall rule for TCP port 8788...
netsh advfirewall firewall delete rule name="ComfyUI Mobile Hub 8788" >nul 2>&1
netsh advfirewall firewall add rule name="ComfyUI Mobile Hub 8788" dir=in action=allow protocol=TCP localport=8788
if %errorlevel%==0 (
    echo.
    echo [SUCCESS] Port 8788 is now allowed. Your iPhone can connect!
) else (
    echo.
    echo [FAILED] Please right-click this file and select Run as administrator.
)
pause
