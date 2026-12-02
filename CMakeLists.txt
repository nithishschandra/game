cmake_minimum_required(VERSION 3.20)
project(YoruMachi LANGUAGES CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_CXX_EXTENSIONS OFF)

if(MSVC)
  add_compile_options(/utf-8 /W3 /EHsc)
endif()

# Shared Core (World Geometry, Networking, Server)
add_library(yorumachi_core STATIC
  src/world_data.cpp
  src/ws_net.cpp
  src/game_server.cpp
)
target_include_directories(yorumachi_core PUBLIC src)
if(WIN32)
  target_link_libraries(yorumachi_core PUBLIC ws2_32)
endif()

# Dedicated Multiplayer Server
add_executable(yorumachi_server
  src/server_main.cpp
)
target_link_libraries(yorumachi_server PRIVATE yorumachi_core)

# Native 3D OpenGL Desktop Client
add_executable(yorumachi_client WIN32
  src/client_main.cpp
  src/renderer3d.cpp
  src/hud_ui.cpp
)
target_link_libraries(yorumachi_client PRIVATE yorumachi_core opengl32 gdi32 user32 winmm)
if(MSVC)
  set_target_properties(yorumachi_client PROPERTIES LINK_FLAGS "/ENTRY:mainCRTStartup")
endif()

# Automated C++20 Test Suite
enable_testing()
add_executable(yorumachi_tests
  tests/test_main.cpp
)
target_link_libraries(yorumachi_tests PRIVATE yorumachi_core)
add_test(NAME YoruMachiTests COMMAND yorumachi_tests)
