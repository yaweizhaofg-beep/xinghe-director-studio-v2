@echo off
cd /d "%~dp0"
setlocal
set "PYTHON_EXE=%USERPROFILE%\.cache\codex-runtimes\codex-primary-runtime\dependencies\python\python.exe"
if exist "%PYTHON_EXE%" goto launch
for /d %%B in ("%ProgramFiles%\Blender Foundation\Blender *" "%LOCALAPPDATA%\Programs\Blender Foundation\Blender *" "%ProgramFiles(x86)%\Steam\steamapps\common\Blender") do (
  if exist "%%~fB\blender.exe" for /d %%V in ("%%~fB\*") do if exist "%%~fV\python\bin\python.exe" set "PYTHON_EXE=%%~fV\python\bin\python.exe"
)
if exist "%PYTHON_EXE%" goto launch
where py >nul 2>nul
if errorlevel 1 goto usepath
py -3 -B server\windows_demo.py
if errorlevel 1 pause
exit /b
:usepath
set "PYTHON_EXE=python"
:launch
"%PYTHON_EXE%" -B server\windows_demo.py
if errorlevel 1 pause
