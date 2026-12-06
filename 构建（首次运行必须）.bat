@echo off
chcp 65001 >nul
setlocal EnableExtensions EnableDelayedExpansion
cd /d "%~dp0"

set "ROOT=%CD%"
set "RUNTIME=%ROOT%\runtime"
set "EMBED=%RUNTIME%\python"
set "PY=%EMBED%\python.exe"
set "PYVER=3.12.10"
set "PY_URL=https://www.python.org/ftp/python/%PYVER%/python-%PYVER%-embed-amd64.zip"
set "WITH_FRIDA=0"
set "WITH_ANDROID=0"
set "WITH_EXTRACT=0"
set "NO_PAUSE=0"

:parse_args
if "%~1"=="" goto args_done
if /I "%~1"=="--with-frida" set "WITH_FRIDA=1"
if /I "%~1"=="--with-android" (
  set "WITH_ANDROID=1"
  set "WITH_FRIDA=1"
)
if /I "%~1"=="--with-extract" set "WITH_EXTRACT=1"
if /I "%~1"=="--full" (
  set "WITH_FRIDA=1"
  set "WITH_ANDROID=1"
  set "WITH_EXTRACT=1"
)
if /I "%~1"=="--no-pause" set "NO_PAUSE=1"
shift
goto parse_args
:args_done

echo ============================================================
echo  Gf1_AccountEval - self-contained build
echo ============================================================
echo  This script downloads a minimal embeddable Python runtime
echo  into .\runtime and installs only the desktop GUI dependencies.
echo  No system Python is required.
echo.
echo  Optional: --with-android (Android proxy capture)
echo            --with-extract (UnityPy avatar extraction)
echo.

if not exist "%RUNTIME%" mkdir "%RUNTIME%"

if not exist "%PY%" (
  echo [1/4] Downloading Python %PYVER% embeddable ...
  set "ZIP=%RUNTIME%\python-embed.zip"
  call :download "%PY_URL%" "!ZIP!"
  if errorlevel 1 goto fail
  echo [2/4] Extracting runtime ...
  powershell -NoProfile -ExecutionPolicy Bypass -Command "Expand-Archive -LiteralPath '!ZIP!' -DestinationPath '%EMBED%' -Force"
  if errorlevel 1 goto fail
  del /q "!ZIP!" >nul 2>&1
  > "%EMBED%\python312._pth" (
    echo python312.zip
    echo .
    echo ..\..
    echo Lib\site-packages
    echo import site
  )
  echo [3/4] Bootstrapping pip ...
  set "GETPIP=%RUNTIME%\get-pip.py"
  call :download "https://bootstrap.pypa.io/get-pip.py" "!GETPIP!"
  if errorlevel 1 goto fail
  "%PY%" "!GETPIP!" --no-warn-script-location --no-cache-dir
  if errorlevel 1 goto fail
  del /q "!GETPIP!" >nul 2>&1
) else (
  echo [1/4] Reusing runtime: %PY%
  echo [2/4] Runtime already extracted
  echo [3/4] pip already available
)

rem Always repair the search path (project root = ..\.. from runtime\python).
> "%EMBED%\python312._pth" (
  echo python312.zip
  echo .
  echo ..\..
  echo Lib\site-packages
  echo import site
)

echo [4/4] Installing desktop dependencies ...
"%PY%" -m pip install --disable-pip-version-check --no-warn-script-location --no-cache-dir -r "%ROOT%\requirements\runtime.txt"
if errorlevel 1 goto fail

if "%WITH_FRIDA%"=="1" (
  echo      Installing live-capture dependency frida ...
  "%PY%" -m pip install --disable-pip-version-check --no-warn-script-location --no-cache-dir -r "%ROOT%\requirements\base.txt"
  if errorlevel 1 goto fail
)
if "%WITH_ANDROID%"=="1" (
  echo      Installing Android capture dependencies ...
  "%PY%" -m pip install --disable-pip-version-check --no-warn-script-location --no-cache-dir -r "%ROOT%\requirements\android.txt"
  if errorlevel 1 goto fail
)
if "%WITH_EXTRACT%"=="1" (
  echo      Installing extraction dependencies ...
  "%PY%" -m pip install --disable-pip-version-check --no-warn-script-location --no-cache-dir -r "%ROOT%\requirements\extract.txt"
  if errorlevel 1 goto fail
)

echo.
echo Running tests with the bundled runtime ...
"%PY%" -m unittest discover -s "%ROOT%\tests" -q
if errorlevel 1 goto fail

echo.
echo ============================================================
echo  Build complete. Self-contained runtime:
echo    %PY%
echo  Start the app:
echo    运行.bat
echo ============================================================
if "%NO_PAUSE%"=="0" pause
exit /b 0

:download
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ProgressPreference='SilentlyContinue'; [Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; Invoke-WebRequest -UseBasicParsing -Uri '%~1' -OutFile '%~2'"
exit /b %errorlevel%

:fail
echo.
echo [ERROR] Build failed. Read the message above.
if "%NO_PAUSE%"=="0" pause
exit /b 1
