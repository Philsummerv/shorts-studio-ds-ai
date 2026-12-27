' Runs a .cmd with no console window and waits for it, so a scheduled run cannot be killed by closing a window.
' Usage: wscript.exe run_hidden.vbs "<path to .cmd>"
Set sh = CreateObject("WScript.Shell")
WScript.Quit sh.Run("cmd.exe /c """"" & WScript.Arguments(0) & """""", 0, True)
