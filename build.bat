@echo off
setlocal

if not exist build mkdir build
if not exist build\obj mkdir build\obj

call "C:\Program Files (x86)\Microsoft Visual Studio\18\BuildTools\VC\Auxiliary\Build\vcvars64.bat" >nul
if errorlevel 1 (
  echo Failed to initialize MSVC x64 environment.
  exit /b 1
)

echo [1/3] Building yorumachi_server.exe...
cl /nologo /std:c++20 /O2 /EHsc /utf-8 /W3 /Isrc /Fo:build\obj\ ^
  src\world_data.cpp src\ws_net.cpp src\game_server.cpp src\server_main.cpp ^
  /Fe:build\yorumachi_server.exe ws2_32.lib
if errorlevel 1 exit /b 1

echo [2/3] Building yorumachi_client.exe...
cl /nologo /std:c++20 /O2 /EHsc /utf-8 /W3 /Isrc /Fo:build\obj\ ^
  src\world_data.cpp src\ws_net.cpp src\renderer3d.cpp src\hud_ui.cpp src\client_main.cpp ^
  /Fe:build\yorumachi_client.exe ws2_32.lib opengl32.lib gdi32.lib user32.lib winmm.lib ^
  /link /SUBSYSTEM:WINDOWS /ENTRY:mainCRTStartup
if errorlevel 1 exit /b 1

echo [3/3] Building yorumachi_tests.exe...
cl /nologo /std:c++20 /O2 /EHsc /utf-8 /W3 /Isrc /Fo:build\obj\ ^
  src\world_data.cpp src\ws_net.cpp src\game_server.cpp tests\test_main.cpp ^
  /Fe:build\yorumachi_tests.exe ws2_32.lib
if errorlevel 1 exit /b 1

echo Build succeeded! Outputs in build\
