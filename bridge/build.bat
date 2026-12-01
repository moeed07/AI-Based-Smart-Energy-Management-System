@echo off
REM Builds bridge\build\EnergyBridge.exe from the ORIGINAL C++ sources + EnergyBridge.cpp.
REM main.cpp is compiled with its main() renamed so loadInitialGrid() is reused as-is.
setlocal
set "ROOT=%~dp0.."
set "OUT=%~dp0build"
if not exist "%OUT%" mkdir "%OUT%"

where cl.exe >nul 2>nul
if not errorlevel 1 goto :compile
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
for /f "usebackq tokens=*" %%i in (`"%VSWHERE%" -latest -products * -property installationPath`) do set "VSPATH=%%i"
if not defined VSPATH goto :novs
call "%VSPATH%\VC\Auxiliary\Build\vcvars64.bat" >nul
goto :compile

:novs
echo [build] Could not find Visual Studio. Open "Developer Command Prompt for VS" and run this file again.
exit /b 1

:compile
pushd "%OUT%"
cl /nologo /EHsc /std:c++17 /O2 /c /Dmain=energymind_console_main "%ROOT%\main.cpp" /Fo"main_lib.obj" || goto :fail
cl /nologo /EHsc /std:c++17 /O2 "%~dp0EnergyBridge.cpp" "%ROOT%\Gridstorage.cpp" "%ROOT%\Usageanalytics.cpp" "%ROOT%\Loadoptimizer.cpp" main_lib.obj /Fe"EnergyBridge.exe" || goto :fail
popd
echo [build] OK -^> %OUT%\EnergyBridge.exe
exit /b 0

:fail
popd
echo [build] FAILED
exit /b 1
