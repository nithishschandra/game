#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif

#include <winsock2.h>
#include <ws2tcpip.h>

#include "ws_net.hpp"

#include <algorithm>
#include <array>
#include <cctype>
#include <cstring>
#include <random>

namespace yorumachi {

namespace {

std::array<uint8_t, 20> sha1Digest(const std::string& input) {
  uint32_t h0 = 0x67452301;
  uint32_t h1 = 0xEFCDAB89;
  uint32_t h2 = 0x98BADCFE;
  uint32_t h3 = 0x10325476;
  uint32_t h4 = 0xC3D2E1F0;

  std::vector<uint8_t> msg(input.begin(), input.end());
  uint64_t bitLen = static_cast<uint64_t>(msg.size()) * 8ULL;
  msg.push_back(0x80);
  while ((msg.size() % 64) != 56) msg.push_back(0x00);
  for (int i = 7; i >= 0; --i) {
    msg.push_back(static_cast<uint8_t>((bitLen >> (i * 8)) & 0xFF));
  }

  auto rotl = [](uint32_t v, int n) -> uint32_t { return (v << n) | (v >> (32 - n)); };

  for (size_t offset = 0; offset < msg.size(); offset += 64) {
    uint32_t w[80]{};
    for (int i = 0; i < 16; ++i) {
      w[i] = (static_cast<uint32_t>(msg[offset + i * 4]) << 24) |
             (static_cast<uint32_t>(msg[offset + i * 4 + 1]) << 16) |
             (static_cast<uint32_t>(msg[offset + i * 4 + 2]) << 8) |
             (static_cast<uint32_t>(msg[offset + i * 4 + 3]));
    }
    for (int i = 16; i < 80; ++i) {
      w[i] = rotl(w[i - 3] ^ w[i - 8] ^ w[i - 14] ^ w[i - 16], 1);
    }

    uint32_t a = h0, b = h1, c = h2, d = h3, e = h4;
    for (int i = 0; i < 80; ++i) {
      uint32_t f = 0, k = 0;
      if (i < 20) { f = (b & c) | ((~b) & d); k = 0x5A827999; }
      else if (i < 40) { f = b ^ c ^ d; k = 0x6ED9EBA1; }
      else if (i < 60) { f = (b & c) | (b & d) | (c & d); k = 0x8F1BBCDC; }
      else { f = b ^ c ^ d; k = 0xCA62C1D6; }
      uint32_t temp = rotl(a, 5) + f + e + k + w[i];
      e = d; d = c; c = rotl(b, 30); b = a; a = temp;
    }
    h0 += a; h1 += b; h2 += c; h3 += d; h4 += e;
  }

  std::array<uint8_t, 20> out{};
  uint32_t hs[5] = {h0, h1, h2, h3, h4};
  for (int i = 0; i < 5; ++i) {
    out[i * 4 + 0] = static_cast<uint8_t>((hs[i] >> 24) & 0xFF);
    out[i * 4 + 1] = static_cast<uint8_t>((hs[i] >> 16) & 0xFF);
    out[i * 4 + 2] = static_cast<uint8_t>((hs[i] >> 8) & 0xFF);
    out[i * 4 + 3] = static_cast<uint8_t>(hs[i] & 0xFF);
  }
  return out;
}

std::string base64Encode(const uint8_t* data, size_t len) {
  static constexpr char tbl[] = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  std::string out;
  out.reserve(((len + 2) / 3) * 4);
  for (size_t i = 0; i < len; i += 3) {
    uint32_t b = static_cast<uint32_t>(data[i]) << 16;
    if (i + 1 < len) b |= static_cast<uint32_t>(data[i + 1]) << 8;
    if (i + 2 < len) b |= static_cast<uint32_t>(data[i + 2]);
    out.push_back(tbl[(b >> 18) & 0x3F]);
    out.push_back(tbl[(b >> 12) & 0x3F]);
    out.push_back((i + 1 < len) ? tbl[(b >> 6) & 0x3F] : '=');
    out.push_back((i + 2 < len) ? tbl[b & 0x3F] : '=');
  }
  return out;
}

std::string wsAcceptKey(const std::string& clientKey) {
  auto digest = sha1Digest(clientKey + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11");
  return base64Encode(digest.data(), digest.size());
}

bool sendAll(SOCKET s, const char* buf, size_t len) {
  size_t sent = 0;
  while (sent < len) {
    int n = ::send(s, buf + sent, static_cast<int>(len - sent), 0);
    if (n <= 0) return false;
    sent += static_cast<size_t>(n);
  }
  return true;
}

bool recvExact(SOCKET s, uint8_t* buf, size_t len) {
  size_t got = 0;
  while (got < len) {
    int n = ::recv(s, reinterpret_cast<char*>(buf + got), static_cast<int>(len - got), 0);
    if (n <= 0) return false;
    got += static_cast<size_t>(n);
  }
  return true;
}

std::string toLowerCopy(std::string s) {
  for (char& c : s) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
  return s;
}

std::string trimCopy(const std::string& s) {
  size_t b = 0;
  while (b < s.size() && (s[b] == ' ' || s[b] == '\t' || s[b] == '\r' || s[b] == '\n')) ++b;
  size_t e = s.size();
  while (e > b && (s[e - 1] == ' ' || s[e - 1] == '\t' || s[e - 1] == '\r' || s[e - 1] == '\n')) --e;
  return s.substr(b, e - b);
}

bool readWsFrame(SOCKET s, uint8_t& outOpcode, bool& outFin, std::string& outPayload) {
  uint8_t hdr[2]{};
  if (!recvExact(s, hdr, 2)) return false;
  outFin = (hdr[0] & 0x80) != 0;
  outOpcode = hdr[0] & 0x0F;
  bool masked = (hdr[1] & 0x80) != 0;
  uint64_t len = hdr[1] & 0x7F;
  if (len == 126) {
    uint8_t ext[2]{};
    if (!recvExact(s, ext, 2)) return false;
    len = (static_cast<uint64_t>(ext[0]) << 8) | ext[1];
  } else if (len == 127) {
    uint8_t ext[8]{};
    if (!recvExact(s, ext, 8)) return false;
    len = 0;
    for (int i = 0; i < 8; ++i) len = (len << 8) | ext[i];
  }
  if (len > 4ULL * 1024ULL * 1024ULL) return false;

  uint8_t mask[4]{};
  if (masked && !recvExact(s, mask, 4)) return false;

  outPayload.resize(static_cast<size_t>(len));
  if (len > 0 && !recvExact(s, reinterpret_cast<uint8_t*>(outPayload.data()), static_cast<size_t>(len))) {
    return false;
  }
  if (masked) {
    for (size_t i = 0; i < outPayload.size(); ++i) {
      outPayload[i] = static_cast<char>(static_cast<uint8_t>(outPayload[i]) ^ mask[i & 3]);
    }
  }
  return true;
}

} // namespace

void ensureWinsockInitialized() {
  static struct WsaGuard {
    WsaGuard() {
      WSADATA wsa{};
      WSAStartup(MAKEWORD(2, 2), &wsa);
    }
    ~WsaGuard() { WSACleanup(); }
  } guard;
}

WsServer::~WsServer() {
  stop();
}

bool WsServer::start(uint16_t port, const std::string& bindIp) {
  ensureWinsockInitialized();
  if (running_.load()) return false;

  SOCKET s = ::socket(AF_INET, SOCK_STREAM, IPPROTO_TCP);
  if (s == INVALID_SOCKET) return false;

  BOOL opt = TRUE;
  ::setsockopt(s, SOL_SOCKET, SO_REUSEADDR, reinterpret_cast<const char*>(&opt), sizeof(opt));

  sockaddr_in addr{};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(port);
  if (::inet_pton(AF_INET, bindIp.c_str(), &addr.sin_addr) != 1) {
    addr.sin_addr.s_addr = INADDR_ANY;
  }

  if (::bind(s, reinterpret_cast<sockaddr*>(&addr), sizeof(addr)) == SOCKET_ERROR) {
    ::closesocket(s);
    return false;
  }
  if (::listen(s, SOMAXCONN) == SOCKET_ERROR) {
    ::closesocket(s);
    return false;
  }

  sockaddr_in bound{};
  int blen = sizeof(bound);
  if (::getsockname(s, reinterpret_cast<sockaddr*>(&bound), &blen) == 0) {
    port_ = ntohs(bound.sin_port);
  } else {
    port_ = port;
  }

  listenSock_ = static_cast<uintptr_t>(s);
  running_.store(true);
  acceptThread_ = std::thread(&WsServer::acceptLoop, this);
  return true;
}

void WsServer::stop() {
  if (!running_.exchange(false)) return;

  SOCKET ls = static_cast<SOCKET>(listenSock_);
  listenSock_ = ~uintptr_t(0);
  if (ls != INVALID_SOCKET) {
    ::shutdown(ls, SD_BOTH);
    ::closesocket(ls);
  }
  if (acceptThread_.joinable()) {
    acceptThread_.join();
  }

  std::vector<std::shared_ptr<ClientConn>> copy;
  {
    std::lock_guard<std::mutex> lk(clientsMtx_);
    for (auto& [id, c] : clients_) copy.push_back(c);
    clients_.clear();
  }
  for (auto& c : copy) {
    c->closed.store(true);
    SOCKET cs = static_cast<SOCKET>(c->sock);
    if (cs != INVALID_SOCKET) {
      ::shutdown(cs, SD_BOTH);
      ::closesocket(cs);
    }
    if (c->worker.joinable()) c->worker.join();
  }
}

void WsServer::acceptLoop() {
  while (running_.load()) {
    SOCKET ls = static_cast<SOCKET>(listenSock_);
    if (ls == INVALID_SOCKET) break;
    sockaddr_in caddr{};
    int clen = sizeof(caddr);
    SOCKET cs = ::accept(ls, reinterpret_cast<sockaddr*>(&caddr), &clen);
    if (cs == INVALID_SOCKET) break;

    BOOL nodelay = TRUE;
    ::setsockopt(cs, IPPROTO_TCP, TCP_NODELAY, reinterpret_cast<const char*>(&nodelay), sizeof(nodelay));

    auto conn = std::make_shared<ClientConn>();
    conn->id = nextId_.fetch_add(1);
    conn->sock = static_cast<uintptr_t>(cs);
    {
      std::lock_guard<std::mutex> lk(clientsMtx_);
      clients_[conn->id] = conn;
    }
    conn->worker = std::thread(&WsServer::handleClient, this, conn);
  }
}

void WsServer::handleClient(std::shared_ptr<ClientConn> conn) {
  SOCKET cs = static_cast<SOCKET>(conn->sock);

  // Read HTTP header
  std::string rawReq;
  char buf[2048];
  size_t hdrEnd = std::string::npos;
  while (rawReq.size() < 16384) {
    int n = ::recv(cs, buf, sizeof(buf), 0);
    if (n <= 0) break;
    rawReq.append(buf, buf + n);
    hdrEnd = rawReq.find("\r\n\r\n");
    if (hdrEnd != std::string::npos) break;
  }

  auto cleanupSocket = [&]() {
    conn->closed.store(true);
    ::shutdown(cs, SD_BOTH);
    ::closesocket(cs);
    conn->sock = ~uintptr_t(0);
    std::lock_guard<std::mutex> lk(clientsMtx_);
    clients_.erase(conn->id);
  };

  if (hdrEnd == std::string::npos) {
    cleanupSocket();
    return;
  }

  std::string headerBlock = rawReq.substr(0, hdrEnd);
  std::string leftover = rawReq.substr(hdrEnd + 4);

  size_t firstLineEnd = headerBlock.find("\r\n");
  std::string reqLine = firstLineEnd == std::string::npos ? headerBlock : headerBlock.substr(0, firstLineEnd);
  size_t sp1 = reqLine.find(' ');
  size_t sp2 = sp1 == std::string::npos ? std::string::npos : reqLine.find(' ', sp1 + 1);
  std::string method = sp1 == std::string::npos ? "GET" : reqLine.substr(0, sp1);
  std::string path = (sp1 != std::string::npos && sp2 != std::string::npos) ? reqLine.substr(sp1 + 1, sp2 - sp1 - 1) : "/";

  std::unordered_map<std::string, std::string> headers;
  size_t linePos = firstLineEnd == std::string::npos ? headerBlock.size() : firstLineEnd + 2;
  while (linePos < headerBlock.size()) {
    size_t next = headerBlock.find("\r\n", linePos);
    std::string line = next == std::string::npos ? headerBlock.substr(linePos) : headerBlock.substr(linePos, next - linePos);
    size_t colon = line.find(':');
    if (colon != std::string::npos) {
      headers[toLowerCopy(trimCopy(line.substr(0, colon)))] = trimCopy(line.substr(colon + 1));
    }
    if (next == std::string::npos) break;
    linePos = next + 2;
  }

  auto upIt = headers.find("upgrade");
  auto keyIt = headers.find("sec-websocket-key");
  if (upIt != headers.end() && toLowerCopy(upIt->second) == "websocket" && keyIt != headers.end()) {
    std::string accept = wsAcceptKey(keyIt->second);
    std::string resp =
      "HTTP/1.1 101 Switching Protocols\r\n"
      "Upgrade: websocket\r\n"
      "Connection: Upgrade\r\n"
      "Sec-WebSocket-Accept: " + accept + "\r\n\r\n";
    if (!sendAll(cs, resp.data(), resp.size())) {
      cleanupSocket();
      return;
    }

    if (openHandler_) openHandler_(conn->id);

    std::string fragAccum;
    while (running_.load() && !conn->closed.load()) {
      uint8_t opcode = 0;
      bool fin = true;
      std::string payload;
      if (!readWsFrame(cs, opcode, fin, payload)) break;
      if (opcode == 0x8) {
        sendFrame(*conn, 0x8, "");
        break;
      }
      if (opcode == 0x9) {
        sendFrame(*conn, 0xA, payload);
        continue;
      }
      if (opcode == 0xA) continue;
      if (opcode == 0x1 || opcode == 0x0) {
        fragAccum += payload;
        if (fin) {
          if (msgHandler_) msgHandler_(conn->id, fragAccum);
          fragAccum.clear();
        }
      }
    }

    if (closeHandler_) closeHandler_(conn->id);
    cleanupSocket();
    return;
  }

  // Regular HTTP request
  HttpResponse res = httpHandler_ ? httpHandler_(method, path) : HttpResponse{404, "text/plain", "Not Found"};
  std::string statusText = res.status == 200 ? "OK" : (res.status == 404 ? "Not Found" : "Error");
  std::string http =
    "HTTP/1.1 " + std::to_string(res.status) + " " + statusText + "\r\n"
    "Content-Type: " + res.contentType + "\r\n"
    "Content-Length: " + std::to_string(res.body.size()) + "\r\n"
    "Connection: close\r\n\r\n" + res.body;
  sendAll(cs, http.data(), http.size());
  cleanupSocket();
}

bool WsServer::sendFrame(ClientConn& conn, uint8_t opcode, const std::string& payload) {
  std::lock_guard<std::mutex> lk(conn.sendMtx);
  if (conn.closed.load()) return false;
  SOCKET cs = static_cast<SOCKET>(conn.sock);
  if (cs == INVALID_SOCKET) return false;

  std::vector<uint8_t> frame;
  frame.reserve(payload.size() + 10);
  frame.push_back(static_cast<uint8_t>(0x80 | (opcode & 0x0F)));
  size_t len = payload.size();
  if (len < 126) {
    frame.push_back(static_cast<uint8_t>(len));
  } else if (len < 65536) {
    frame.push_back(126);
    frame.push_back(static_cast<uint8_t>((len >> 8) & 0xFF));
    frame.push_back(static_cast<uint8_t>(len & 0xFF));
  } else {
    frame.push_back(127);
    uint64_t l64 = len;
    for (int i = 7; i >= 0; --i) frame.push_back(static_cast<uint8_t>((l64 >> (i * 8)) & 0xFF));
  }
  frame.insert(frame.end(), payload.begin(), payload.end());
  return sendAll(cs, reinterpret_cast<const char*>(frame.data()), frame.size());
}

bool WsServer::sendText(uint64_t connId, const std::string& text) {
  std::shared_ptr<ClientConn> conn;
  {
    std::lock_guard<std::mutex> lk(clientsMtx_);
    auto it = clients_.find(connId);
    if (it == clients_.end()) return false;
    conn = it->second;
  }
  return sendFrame(*conn, 0x1, text);
}

void WsServer::pingAll() {
  std::vector<std::shared_ptr<ClientConn>> copy;
  {
    std::lock_guard<std::mutex> lk(clientsMtx_);
    for (auto& [id, c] : clients_) copy.push_back(c);
  }
  for (auto& c : copy) sendFrame(*c, 0x9, "");
}

void WsServer::closeConn(uint64_t connId) {
  std::shared_ptr<ClientConn> conn;
  {
    std::lock_guard<std::mutex> lk(clientsMtx_);
    auto it = clients_.find(connId);
    if (it == clients_.end()) return;
    conn = it->second;
  }
  conn->closed.store(true);
  SOCKET cs = static_cast<SOCKET>(conn->sock);
  if (cs != INVALID_SOCKET) {
    ::shutdown(cs, SD_BOTH);
    ::closesocket(cs);
  }
}

// --- WsClient ---
WsClient::~WsClient() {
  close();
}

bool WsClient::connect(const std::string& host, uint16_t port, const std::string& path) {
  ensureWinsockInitialized();
  close();

  addrinfo hints{};
  hints.ai_family = AF_INET;
  hints.ai_socktype = SOCK_STREAM;
  addrinfo* res = nullptr;
  std::string portStr = std::to_string(port);
  if (::getaddrinfo(host.c_str(), portStr.c_str(), &hints, &res) != 0 || !res) {
    return false;
  }

  SOCKET s = ::socket(res->ai_family, res->ai_socktype, res->ai_protocol);
  if (s == INVALID_SOCKET || ::connect(s, res->ai_addr, static_cast<int>(res->ai_addrlen)) == SOCKET_ERROR) {
    if (s != INVALID_SOCKET) ::closesocket(s);
    ::freeaddrinfo(res);
    return false;
  }
  ::freeaddrinfo(res);

  BOOL nodelay = TRUE;
  ::setsockopt(s, IPPROTO_TCP, TCP_NODELAY, reinterpret_cast<const char*>(&nodelay), sizeof(nodelay));

  std::random_device rd;
  uint8_t nonce[16];
  for (int i = 0; i < 16; ++i) nonce[i] = static_cast<uint8_t>(rd() & 0xFF);
  std::string key = base64Encode(nonce, 16);

  std::string req =
    "GET " + path + " HTTP/1.1\r\n"
    "Host: " + host + ":" + portStr + "\r\n"
    "Upgrade: websocket\r\n"
    "Connection: Upgrade\r\n"
    "Sec-WebSocket-Key: " + key + "\r\n"
    "Sec-WebSocket-Version: 13\r\n\r\n";
  if (!sendAll(s, req.data(), req.size())) {
    ::closesocket(s);
    return false;
  }

  std::string resp;
  char cbuf[1024];
  size_t hdrEnd = std::string::npos;
  while (resp.size() < 8192) {
    int n = ::recv(s, cbuf, sizeof(cbuf), 0);
    if (n <= 0) break;
    resp.append(cbuf, cbuf + n);
    hdrEnd = resp.find("\r\n\r\n");
    if (hdrEnd != std::string::npos) break;
  }
  if (hdrEnd == std::string::npos || resp.find("101") == std::string::npos) {
    ::closesocket(s);
    return false;
  }

  sock_ = static_cast<uintptr_t>(s);
  connected_.store(true);
  recvThread_ = std::thread(&WsClient::recvLoop, this);
  return true;
}

void WsClient::close() {
  if (!connected_.exchange(false)) {
    SOCKET s = static_cast<SOCKET>(sock_);
    if (s != INVALID_SOCKET) {
      ::closesocket(s);
      sock_ = ~uintptr_t(0);
    }
    if (recvThread_.joinable()) recvThread_.join();
    return;
  }
  sendFrame(0x8, "");
  SOCKET s = static_cast<SOCKET>(sock_);
  if (s != INVALID_SOCKET) {
    ::shutdown(s, SD_BOTH);
    ::closesocket(s);
    sock_ = ~uintptr_t(0);
  }
  if (recvThread_.joinable()) recvThread_.join();
}

bool WsClient::sendFrame(uint8_t opcode, const std::string& payload) {
  std::lock_guard<std::mutex> lk(sendMtx_);
  SOCKET s = static_cast<SOCKET>(sock_);
  if (s == INVALID_SOCKET) return false;

  std::random_device rd;
  uint8_t mask[4] = {
    static_cast<uint8_t>(rd()), static_cast<uint8_t>(rd()),
    static_cast<uint8_t>(rd()), static_cast<uint8_t>(rd())
  };

  std::vector<uint8_t> frame;
  frame.reserve(payload.size() + 14);
  frame.push_back(static_cast<uint8_t>(0x80 | (opcode & 0x0F)));
  size_t len = payload.size();
  if (len < 126) {
    frame.push_back(static_cast<uint8_t>(0x80 | len));
  } else if (len < 65536) {
    frame.push_back(0x80 | 126);
    frame.push_back(static_cast<uint8_t>((len >> 8) & 0xFF));
    frame.push_back(static_cast<uint8_t>(len & 0xFF));
  } else {
    frame.push_back(0x80 | 127);
    uint64_t l64 = len;
    for (int i = 7; i >= 0; --i) frame.push_back(static_cast<uint8_t>((l64 >> (i * 8)) & 0xFF));
  }
  frame.insert(frame.end(), mask, mask + 4);
  for (size_t i = 0; i < len; ++i) {
    frame.push_back(static_cast<uint8_t>(payload[i]) ^ mask[i & 3]);
  }
  return sendAll(s, reinterpret_cast<const char*>(frame.data()), frame.size());
}

bool WsClient::sendText(const std::string& text) {
  if (!connected_.load()) return false;
  return sendFrame(0x1, text);
}

std::vector<std::string> WsClient::pollMessages() {
  std::lock_guard<std::mutex> lk(queueMtx_);
  std::vector<std::string> out;
  out.swap(inbox_);
  return out;
}

void WsClient::recvLoop() {
  SOCKET s = static_cast<SOCKET>(sock_);
  std::string frag;
  while (connected_.load()) {
    uint8_t opcode = 0;
    bool fin = true;
    std::string payload;
    if (!readWsFrame(s, opcode, fin, payload)) break;
    if (opcode == 0x8) break;
    if (opcode == 0x9) {
      sendFrame(0xA, payload);
      continue;
    }
    if (opcode == 0xA) continue;
    if (opcode == 0x1 || opcode == 0x0) {
      frag += payload;
      if (fin) {
        std::lock_guard<std::mutex> lk(queueMtx_);
        inbox_.push_back(std::move(frag));
        frag.clear();
      }
    }
  }
  connected_.store(false);
}

std::string httpGet(const std::string& host, uint16_t port, const std::string& path, int& outStatus) {
  ensureWinsockInitialized();
  outStatus = 0;
  addrinfo hints{};
  hints.ai_family = AF_INET;
  hints.ai_socktype = SOCK_STREAM;
  addrinfo* res = nullptr;
  std::string portStr = std::to_string(port);
  if (::getaddrinfo(host.c_str(), portStr.c_str(), &hints, &res) != 0 || !res) return "";
  SOCKET s = ::socket(res->ai_family, res->ai_socktype, res->ai_protocol);
  if (s == INVALID_SOCKET || ::connect(s, res->ai_addr, static_cast<int>(res->ai_addrlen)) == SOCKET_ERROR) {
    if (s != INVALID_SOCKET) ::closesocket(s);
    ::freeaddrinfo(res);
    return "";
  }
  ::freeaddrinfo(res);

  std::string req = "GET " + path + " HTTP/1.1\r\nHost: " + host + "\r\nConnection: close\r\n\r\n";
  sendAll(s, req.data(), req.size());
  std::string resp;
  char buf[2048];
  int n;
  while ((n = ::recv(s, buf, sizeof(buf), 0)) > 0) resp.append(buf, buf + n);
  ::closesocket(s);

  size_t sp = resp.find(' ');
  if (sp != std::string::npos) outStatus = std::atoi(resp.c_str() + sp + 1);
  size_t bodyPos = resp.find("\r\n\r\n");
  return bodyPos == std::string::npos ? "" : resp.substr(bodyPos + 4);
}

} // namespace yorumachi
