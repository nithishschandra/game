#pragma once

#ifndef WIN32_LEAN_AND_MEAN
#define WIN32_LEAN_AND_MEAN
#endif
#ifndef NOMINMAX
#define NOMINMAX
#endif

#include <windows.h>
#include <mmsystem.h>

#include <atomic>
#include <cmath>
#include <cstdint>
#include <thread>
#include <vector>

namespace yorumachi {

class GameAudio {
public:
  void setEnabled(bool flag) { enabled_.store(flag); }
  bool isEnabled() const { return enabled_.load(); }

  void playChatPop(bool isWhisper) {
    if (!enabled_.load()) return;
    if (isWhisper) {
      playAsync({{660.0, 0.09, 1, 0.14}, {880.0, 0.12, 1, 0.12}}, 0.07);
    } else {
      playAsync({{523.25, 0.08, 0, 0.14}}, 0.0);
    }
  }

  void playShrineBell() {
    if (!enabled_.load()) return;
    playAsync({{784.0, 0.35, 0, 0.18}, {1174.0, 0.40, 0, 0.13}}, 0.09);
  }

  void playVending() {
    if (!enabled_.load()) return;
    playAsync({{440.0, 0.07, 2, 0.10}, {587.0, 0.12, 2, 0.10}}, 0.08);
  }

private:
  struct Tone { double freq; double dur; int wave; double gain; }; // wave: 0=sine, 1=tri, 2=square

  void playAsync(std::vector<Tone> tones, double secondDelaySec) {
    std::thread([tones = std::move(tones), secondDelaySec]() {
      constexpr int sampleRate = 22050;
      double totalDur = tones[0].dur;
      if (tones.size() > 1) totalDur = std::max(totalDur, secondDelaySec + tones[1].dur);
      size_t numSamples = static_cast<size_t>(totalDur * sampleRate);
      std::vector<int16_t> pcm(numSamples, 0);

      for (size_t idx = 0; idx < tones.size(); ++idx) {
        const auto& t = tones[idx];
        size_t startSample = (idx == 0) ? 0 : static_cast<size_t>(secondDelaySec * sampleRate);
        size_t lenSamples = static_cast<size_t>(t.dur * sampleRate);
        for (size_t i = 0; i < lenSamples && (startSample + i) < numSamples; ++i) {
          double sec = static_cast<double>(i) / sampleRate;
          double env = std::exp(-4.5 * (sec / t.dur));
          double phase = sec * t.freq;
          double s = 0.0;
          if (t.wave == 0) s = std::sin(phase * 6.28318530718);
          else if (t.wave == 1) s = 2.0 * std::abs(2.0 * (phase - std::floor(phase + 0.5))) - 1.0;
          else s = (std::fmod(phase, 1.0) < 0.5) ? 1.0 : -1.0;
          int v = pcm[startSample + i] + static_cast<int>(s * env * t.gain * 32000.0);
          if (v > 32767) v = 32767;
          if (v < -32768) v = -32768;
          pcm[startSample + i] = static_cast<int16_t>(v);
        }
      }

      WAVEFORMATEX fmt{};
      fmt.wFormatTag = WAVE_FORMAT_PCM;
      fmt.nChannels = 1;
      fmt.nSamplesPerSec = sampleRate;
      fmt.wBitsPerSample = 16;
      fmt.nBlockAlign = 2;
      fmt.nAvgBytesPerSec = sampleRate * 2;

      HWAVEOUT hwo = nullptr;
      if (waveOutOpen(&hwo, WAVE_MAPPER, &fmt, 0, 0, CALLBACK_NULL) != MMSYSERR_NOERROR) return;
      WAVEHDR hdr{};
      hdr.lpData = reinterpret_cast<LPSTR>(pcm.data());
      hdr.dwBufferLength = static_cast<DWORD>(pcm.size() * sizeof(int16_t));
      waveOutPrepareHeader(hwo, &hdr, sizeof(hdr));
      waveOutWrite(hwo, &hdr, sizeof(hdr));
      while ((hdr.dwFlags & WHDR_DONE) == 0) Sleep(15);
      waveOutUnprepareHeader(hwo, &hdr, sizeof(hdr));
      waveOutClose(hwo);
    }).detach();
  }

  std::atomic<bool> enabled_{false};
};

} // namespace yorumachi
