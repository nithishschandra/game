#pragma once

#include <atomic>
#include <cstdint>
#include <functional>
#include <memory>
#include <mutex>
#include <string>
#include <thread>
#include <unordered_map>
#include <vector>

namespace yorumachi {

struct HttpResponse {
  int status = 200;
  std::string contentType = "application/json; charset=utf-8";
  std::string body;
};

class WsServer {
public:
  using HttpHandler = std::function<HttpResponse(const std::string& method, const std::string& path)>;
  using OpenHandler = std::function<void(uint64_t connId)>;
  using MessageHandler = std::function<void(uint64_t connId, const std::string& msg)>;
  using CloseHandler = std::function<void(uint64_t connId)>;

  WsServer() = default;
  ~WsServer();

  WsServer(const WsServer&) = delete;
  WsServer& operator=(const WsServer&) = delete;

  void setHttpHandler(HttpHandler fn) { httpHandler_ = std::move(fn); }
  void setOpenHandler(OpenHandler fn) { openHandler_ = std::move(fn); }
  void setMessageHandler(MessageHandler fn) { msgHandler_ = std::move(fn); }
  void setCloseHandler(CloseHandler fn) { closeHandler_ = std::move(fn); }

  bool start(uint16_t port, const std::string& bindIp = "0.0.0.0");
  void stop();
  uint16_t actualPort() const { return port_; }

  bool sendText(uint64_t connId, const std::string& text);
  void pingAll();
  void closeConn(uint64_t connId);

private:
  struct ClientConn {
    uint64_t id = 0;
    uintptr_t sock = ~uintptr_t(0);
    std::mutex sendMtx;
    std::atomic<bool> closed{false};
    std::thread worker;
  };

  void acceptLoop();
  void handleClient(std::shared_ptr<ClientConn> conn);
  bool sendFrame(ClientConn& conn, uint8_t opcode, const std::string& payload);

  uintptr_t listenSock_ = ~uintptr_t(0);
  uint16_t port_ = 0;
  std::atomic<bool> running_{false};
  std::atomic<uint64_t> nextId_{1};
  std::thread acceptThread_;

  std::mutex clientsMtx_;
  std::unordered_map<uint64_t, std::shared_ptr<ClientConn>> clients_;

  HttpHandler httpHandler_;
  OpenHandler openHandler_;
  MessageHandler msgHandler_;
  CloseHandler closeHandler_;
};

class WsClient {
public:
  WsClient() = default;
  ~WsClient();

  WsClient(const WsClient&) = delete;
  WsClient& operator=(const WsClient&) = delete;

  bool connect(const std::string& host, uint16_t port, const std::string& path = "/");
  void close();
  bool isConnected() const { return connected_.load(); }

  bool sendText(const std::string& text);
  std::vector<std::string> pollMessages();

private:
  void recvLoop();
  bool sendFrame(uint8_t opcode, const std::string& payload);

  uintptr_t sock_ = ~uintptr_t(0);
  std::atomic<bool> connected_{false};
  std::mutex sendMtx_;
  std::mutex queueMtx_;
  std::vector<std::string> inbox_;
  std::thread recvThread_;
};

void ensureWinsockInitialized();
std::string httpGet(const std::string& host, uint16_t port, const std::string& path, int& outStatus);

} // namespace yorumachi
