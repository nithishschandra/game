#pragma once

#include <cctype>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <map>
#include <sstream>
#include <stdexcept>
#include <string>
#include <variant>
#include <vector>

namespace yorumachi {

struct JsonValue;
using JsonArray = std::vector<JsonValue>;
using JsonObject = std::map<std::string, JsonValue>;

struct JsonValue {
  using Variant = std::variant<std::nullptr_t, bool, double, std::string, JsonArray, JsonObject>;
  Variant data;

  JsonValue() : data(nullptr) {}
  JsonValue(std::nullptr_t) : data(nullptr) {}
  JsonValue(bool b) : data(b) {}
  JsonValue(int i) : data(static_cast<double>(i)) {}
  JsonValue(int64_t i) : data(static_cast<double>(i)) {}
  JsonValue(double d) : data(d) {}
  JsonValue(const char* s) : data(std::string(s ? s : "")) {}
  JsonValue(std::string s) : data(std::move(s)) {}
  JsonValue(JsonArray arr) : data(std::move(arr)) {}
  JsonValue(JsonObject obj) : data(std::move(obj)) {}

  static JsonValue array() { return JsonValue(JsonArray{}); }
  static JsonValue object() { return JsonValue(JsonObject{}); }

  bool isNull() const { return std::holds_alternative<std::nullptr_t>(data); }
  bool isBool() const { return std::holds_alternative<bool>(data); }
  bool isNumber() const { return std::holds_alternative<double>(data); }
  bool isString() const { return std::holds_alternative<std::string>(data); }
  bool isArray() const { return std::holds_alternative<JsonArray>(data); }
  bool isObject() const { return std::holds_alternative<JsonObject>(data); }

  bool asBool(bool def = false) const {
    if (auto p = std::get_if<bool>(&data)) return *p;
    return def;
  }

  double asDouble(double def = 0.0) const {
    if (auto p = std::get_if<double>(&data)) return *p;
    return def;
  }

  int asInt(int def = 0) const {
    if (auto p = std::get_if<double>(&data)) return static_cast<int>(*p);
    return def;
  }

  int64_t asInt64(int64_t def = 0) const {
    if (auto p = std::get_if<double>(&data)) return static_cast<int64_t>(*p);
    return def;
  }

  std::string asString(const std::string& def = "") const {
    if (auto p = std::get_if<std::string>(&data)) return *p;
    return def;
  }

  const JsonArray& asArray() const {
    static const JsonArray empty;
    if (auto p = std::get_if<JsonArray>(&data)) return *p;
    return empty;
  }

  JsonArray& asArrayMut() {
    if (!isArray()) data = JsonArray{};
    return std::get<JsonArray>(data);
  }

  const JsonObject& asObject() const {
    static const JsonObject empty;
    if (auto p = std::get_if<JsonObject>(&data)) return *p;
    return empty;
  }

  JsonObject& asObjectMut() {
    if (!isObject()) data = JsonObject{};
    return std::get<JsonObject>(data);
  }

  bool has(const std::string& key) const {
    if (auto p = std::get_if<JsonObject>(&data)) {
      return p->find(key) != p->end();
    }
    return false;
  }

  const JsonValue& get(const std::string& key) const {
    static const JsonValue nullVal;
    if (auto p = std::get_if<JsonObject>(&data)) {
      auto it = p->find(key);
      if (it != p->end()) return it->second;
    }
    return nullVal;
  }

  JsonValue& operator[](const std::string& key) {
    return asObjectMut()[key];
  }

  void push(JsonValue val) {
    asArrayMut().push_back(std::move(val));
  }

  static void escapeString(std::string& out, const std::string& s) {
    out.push_back('"');
    for (unsigned char c : s) {
      switch (c) {
        case '"': out += "\\\""; break;
        case '\\': out += "\\\\"; break;
        case '\b': out += "\\b"; break;
        case '\f': out += "\\f"; break;
        case '\n': out += "\\n"; break;
        case '\r': out += "\\r"; break;
        case '\t': out += "\\t"; break;
        default:
          if (c < 0x20) {
            char buf[8];
            std::snprintf(buf, sizeof(buf), "\\u%04x", c);
            out += buf;
          } else {
            out.push_back(static_cast<char>(c));
          }
      }
    }
    out.push_back('"');
  }

  void dumpTo(std::string& out) const {
    if (isNull()) {
      out += "null";
    } else if (isBool()) {
      out += asBool() ? "true" : "false";
    } else if (isNumber()) {
      double v = asDouble();
      if (!std::isfinite(v)) {
        out += "null";
      } else if (std::floor(v) == v && std::abs(v) < 1e15) {
        char buf[32];
        std::snprintf(buf, sizeof(buf), "%.0f", v);
        out += buf;
      } else {
        std::ostringstream oss;
        oss << v;
        out += oss.str();
      }
    } else if (isString()) {
      escapeString(out, asString());
    } else if (isArray()) {
      out.push_back('[');
      const auto& arr = asArray();
      for (size_t i = 0; i < arr.size(); ++i) {
        if (i > 0) out.push_back(',');
        arr[i].dumpTo(out);
      }
      out.push_back(']');
    } else if (isObject()) {
      out.push_back('{');
      const auto& obj = asObject();
      bool first = true;
      for (const auto& [k, v] : obj) {
        if (!first) out.push_back(',');
        first = false;
        escapeString(out, k);
        out.push_back(':');
        v.dumpTo(out);
      }
      out.push_back('}');
    }
  }

  std::string dump() const {
    std::string out;
    out.reserve(128);
    dumpTo(out);
    return out;
  }

  static bool parse(const std::string& input, JsonValue& out) {
    size_t pos = 0;
    try {
      out = parseVal(input, pos);
      skipWs(input, pos);
      return pos == input.size();
    } catch (...) {
      return false;
    }
  }

private:
  static void skipWs(const std::string& s, size_t& pos) {
    while (pos < s.size() && (s[pos] == ' ' || s[pos] == '\t' || s[pos] == '\r' || s[pos] == '\n')) {
      ++pos;
    }
  }

  static void appendUtf8(std::string& out, uint32_t cp) {
    if (cp <= 0x7F) {
      out.push_back(static_cast<char>(cp));
    } else if (cp <= 0x7FF) {
      out.push_back(static_cast<char>(0xC0 | (cp >> 6)));
      out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else if (cp <= 0xFFFF) {
      out.push_back(static_cast<char>(0xE0 | (cp >> 12)));
      out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
      out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    } else {
      out.push_back(static_cast<char>(0xF0 | (cp >> 18)));
      out.push_back(static_cast<char>(0x80 | ((cp >> 12) & 0x3F)));
      out.push_back(static_cast<char>(0x80 | ((cp >> 6) & 0x3F)));
      out.push_back(static_cast<char>(0x80 | (cp & 0x3F)));
    }
  }

  static uint32_t parseHex4(const std::string& s, size_t& pos) {
    if (pos + 4 > s.size()) throw std::runtime_error("eof");
    uint32_t val = 0;
    for (int i = 0; i < 4; ++i) {
      char c = s[pos++];
      val <<= 4;
      if (c >= '0' && c <= '9') val |= static_cast<uint32_t>(c - '0');
      else if (c >= 'a' && c <= 'f') val |= static_cast<uint32_t>(c - 'a' + 10);
      else if (c >= 'A' && c <= 'F') val |= static_cast<uint32_t>(c - 'A' + 10);
      else throw std::runtime_error("hex");
    }
    return val;
  }

  static std::string parseString(const std::string& s, size_t& pos) {
    if (pos >= s.size() || s[pos] != '"') throw std::runtime_error("str");
    ++pos;
    std::string out;
    while (pos < s.size()) {
      char c = s[pos++];
      if (c == '"') return out;
      if (c == '\\') {
        if (pos >= s.size()) throw std::runtime_error("esc");
        char e = s[pos++];
        switch (e) {
          case '"': out.push_back('"'); break;
          case '\\': out.push_back('\\'); break;
          case '/': out.push_back('/'); break;
          case 'b': out.push_back('\b'); break;
          case 'f': out.push_back('\f'); break;
          case 'n': out.push_back('\n'); break;
          case 'r': out.push_back('\r'); break;
          case 't': out.push_back('\t'); break;
          case 'u': {
            uint32_t cp = parseHex4(s, pos);
            if (cp >= 0xD800 && cp <= 0xDBFF && pos + 2 <= s.size() && s[pos] == '\\' && s[pos + 1] == 'u') {
              pos += 2;
              uint32_t low = parseHex4(s, pos);
              if (low >= 0xDC00 && low <= 0xDFFF) {
                cp = 0x10000 + (((cp - 0xD800) << 10) | (low - 0xDC00));
              }
            }
            appendUtf8(out, cp);
            break;
          }
          default: throw std::runtime_error("bad esc");
        }
      } else {
        out.push_back(c);
      }
    }
    throw std::runtime_error("unterminated");
  }

  static JsonValue parseVal(const std::string& s, size_t& pos) {
    skipWs(s, pos);
    if (pos >= s.size()) throw std::runtime_error("eof");
    char c = s[pos];
    if (c == '"') return JsonValue(parseString(s, pos));
    if (c == '{') {
      ++pos;
      JsonObject obj;
      skipWs(s, pos);
      if (pos < s.size() && s[pos] == '}') { ++pos; return JsonValue(std::move(obj)); }
      while (pos < s.size()) {
        skipWs(s, pos);
        std::string key = parseString(s, pos);
        skipWs(s, pos);
        if (pos >= s.size() || s[pos] != ':') throw std::runtime_error("colon");
        ++pos;
        obj[std::move(key)] = parseVal(s, pos);
        skipWs(s, pos);
        if (pos < s.size() && s[pos] == ',') { ++pos; continue; }
        if (pos < s.size() && s[pos] == '}') { ++pos; return JsonValue(std::move(obj)); }
        throw std::runtime_error("obj");
      }
      throw std::runtime_error("obj eof");
    }
    if (c == '[') {
      ++pos;
      JsonArray arr;
      skipWs(s, pos);
      if (pos < s.size() && s[pos] == ']') { ++pos; return JsonValue(std::move(arr)); }
      while (pos < s.size()) {
        arr.push_back(parseVal(s, pos));
        skipWs(s, pos);
        if (pos < s.size() && s[pos] == ',') { ++pos; continue; }
        if (pos < s.size() && s[pos] == ']') { ++pos; return JsonValue(std::move(arr)); }
        throw std::runtime_error("arr");
      }
      throw std::runtime_error("arr eof");
    }
    if (s.compare(pos, 4, "true") == 0) { pos += 4; return JsonValue(true); }
    if (s.compare(pos, 5, "false") == 0) { pos += 5; return JsonValue(false); }
    if (s.compare(pos, 4, "null") == 0) { pos += 4; return JsonValue(nullptr); }
    if (c == '-' || std::isdigit(static_cast<unsigned char>(c))) {
      const char* start = s.c_str() + pos;
      char* end = nullptr;
      double val = std::strtod(start, &end);
      if (end == start) throw std::runtime_error("num");
      pos = static_cast<size_t>(end - s.c_str());
      return JsonValue(val);
    }
    throw std::runtime_error("unexpected");
  }
};

} // namespace yorumachi
