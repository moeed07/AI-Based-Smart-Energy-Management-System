@echo off
setlocal
set "ROOT=%~dp0.."
set "OUT=%~dp0build"
if not exist "%OUT%" mkdir "%OUT%"

where g++ >nul 2>nul
if not errorlevel 1 goto :gpp
where cl.exe >nul 2>nul
if not errorlevel 1 goto :msvc
set "VSWHERE=%ProgramFiles(x86)%\Microsoft Visual Studio\Installer\vswhere.exe"
if exist "%VSWHERE%" for /f "usebackq tokens=*" %%i in (`"%VSWHERE%" -latest -products * -property installationPath`) do set "VSPATH=%%i"
if defined VSPATH call "%VSPATH%\VC\Auxiliary\Build\vcvars64.bat" >nul & goto :msvc
echo [build] No C++ compiler found. Install MinGW-w64 (g++) or Visual Studio Build Tools.
exit /b 1

:gpp
echo [build] Using g++
g++ -std=c++17 -O2 -Dmain=energymind_console_main -c "%ROOT%\main.cpp" -o "%OUT%\main_lib.o" || goto :fail
g++ -std=c++17 -O2 "%~dp0EnergyBridge.cpp" "%ROOT%\Gridstorage.cpp" "%ROOT%\Usageanalytics.cpp" "%ROOT%\Loadoptimizer.cpp" "%OUT%\main_lib.o" -o "%OUT%\EnergyBridge.exe" || goto :fail
goto :ok

:msvc
echo [build] Using Visual Studio
pushd "%OUT%"
cl /nologo /EHsc /std:c++17 /O2 /c /Dmain=energymind_console_main "%ROOT%\main.cpp" /Fo"main_lib.obj" || goto :fail
cl /nologo /EHsc /std:c++17 /O2 "%~dp0EnergyBridge.cpp" "%ROOT%\Gridstorage.cpp" "%ROOT%\Usageanalytics.cpp" "%ROOT%\Loadoptimizer.cpp" main_lib.obj /Fe"EnergyBridge.exe" || goto :fail
popd

:ok
echo [build] OK
exit /b 0

:fail
echo [build] FAILED
exit /b 1