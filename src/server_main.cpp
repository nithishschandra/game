#include "game_server.hpp"

#include <csignal>
#include <cstdlib>
#include <iostream>
#include <string>
#include <thread>

namespace {
std::atomic<bool> g_quit{false};
void onSignal(int) { g_quit.store(true); }
}

int main(int argc, char** argv) {
  uint16_t port = 3000;
  char* envPort = nullptr;
  size_t envLen = 0;
  if (_dupenv_s(&envPort, &envLen, "PORT") == 0 && envPort != nullptr) {
    int p = std::atoi(envPort);
    if (p > 0 && p < 65536) port = static_cast<uint16_t>(p);
    std::free(envPort);
  }
  if (argc > 1) {
    int p = std::atoi(argv[1]);
    if (p > 0 && p < 65536) port = static_cast<uint16_t>(p);
  }

  std::signal(SIGINT, onSignal);
  std::signal(SIGTERM, onSignal);

  yorumachi::GameServer server;
  if (!server.start(port)) {
    std::cerr << "Failed to start YoruMachi C++20 server on port " << port << "\n";
    return 1;
  }

  std::cout << "YoruMachi C++20 City Server running on port " << server.port() << std::endl;
  while (!g_quit.load()) {
    std::this_thread::sleep_for(std::chrono::milliseconds(200));
  }

  server.stop();
  return 0;
}
