// Помічник Світильника для Windows: бере один канал із багатоканального входу через WASAPI (Chromium віддає лише 2).
//   audiotap.exe list               → JSON зі списком входів
//   audiotap.exe <id> <канал з 1>   → сирий звук у stdout: 16 кГц, моно, s16le
// Завершується, коли програма закриває stdin або від'єднали пристрій. Той самий протокол, що в audiotap.swift.
#define COBJMACROS
#define _USE_MATH_DEFINES
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <initguid.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <functiondiscoverykeys_devpkey.h>
#include <shellapi.h>
#include <stdio.h>
#include <stdlib.h>
#ifndef M_PI
#define M_PI 3.14159265358979323846
#endif
#include "pick.h"

static void die(const char *m, int code) { DWORD n; WriteFile(GetStdHandle(STD_ERROR_HANDLE), m, (DWORD)strlen(m), &n, NULL); ExitProcess(code); }
static void hr_die(HRESULT hr) {
  if (hr == E_ACCESSDENIED) die("no-permission", 4);
  if (hr == AUDCLNT_E_DEVICE_INVALIDATED) die("device-lost", 6);
  char b[64]; snprintf(b, sizeof b, "start-failed 0x%08lx", (unsigned long)hr); die(b, 5);
}
static void out(const void *p, DWORD n) { const char *c = p; while (n) { DWORD w; if (!WriteFile(GetStdHandle(STD_OUTPUT_HANDLE), c, n, &w, NULL) || !w) ExitProcess(0); c += w; n -= w; } }
static void json(const WCHAR *w) {
  char b[2048]; int n = WideCharToMultiByte(CP_UTF8, 0, w, -1, b, sizeof b, NULL, NULL); out("\"", 1);
  for (int i = 0; i < n - 1; i++) { unsigned char c = b[i]; if (c == '"' || c == '\\') out("\\", 1); if (c >= 32) out(&c, 1); }
  out("\"", 1);
}
static DWORD WINAPI watch(LPVOID x) { char b[64]; DWORD n; (void)x; while (ReadFile(GetStdHandle(STD_INPUT_HANDLE), b, sizeof b, &n, NULL) && n) {} ExitProcess(0); }
static WAVEFORMATEX *mix(IMMDevice *d, IAudioClient **ac, HRESULT *hr) {
  WAVEFORMATEX *f = NULL; *ac = NULL;
  *hr = IMMDevice_Activate(d, &IID_IAudioClient, CLSCTX_ALL, NULL, (void **)ac);
  if (SUCCEEDED(*hr)) *hr = IAudioClient_GetMixFormat(*ac, &f);
  return SUCCEEDED(*hr) ? f : NULL;
}
static void list(IMMDeviceEnumerator *en) {
  IMMDeviceCollection *col; UINT n = 0; int first = 1; out("[", 1);
  if (SUCCEEDED(IMMDeviceEnumerator_EnumAudioEndpoints(en, eCapture, DEVICE_STATE_ACTIVE, &col))) IMMDeviceCollection_GetCount(col, &n);
  for (UINT i = 0; i < n; i++) {
    IMMDevice *d; LPWSTR id; IPropertyStore *ps; PROPVARIANT v; IAudioClient *ac; HRESULT hr; PropVariantInit(&v);
    if (FAILED(IMMDeviceCollection_Item(col, i, &d)) || FAILED(IMMDevice_GetId(d, &id))) continue;
    WAVEFORMATEX *f = mix(d, &ac, &hr); if (!f) continue;
    if (SUCCEEDED(IMMDevice_OpenPropertyStore(d, STGM_READ, &ps))) IPropertyStore_GetValue(ps, &PKEY_Device_FriendlyName, &v);
    if (!first) out(",", 1); first = 0;
    out("{\"uid\":", 7); json(id); out(",\"name\":", 8); json(v.vt == VT_LPWSTR ? v.pwszVal : L"?");
    char b[40]; out(b, snprintf(b, sizeof b, ",\"channels\":%d}", f->nChannels));
  }
  out("]", 1);
}

int main(void) {
  int argc; LPWSTR *argv = CommandLineToArgvW(GetCommandLineW(), &argc);
  IMMDeviceEnumerator *en; HRESULT hr = CoInitializeEx(NULL, COINIT_MULTITHREADED);
  if (FAILED(hr) || FAILED(hr = CoCreateInstance(&CLSID_MMDeviceEnumerator, NULL, CLSCTX_ALL, &IID_IMMDeviceEnumerator, (void **)&en))) hr_die(hr);
  if (argc == 2 && !wcscmp(argv[1], L"list")) { list(en); return 0; }
  int ch = argc == 3 ? _wtoi(argv[2]) : 0; if (ch < 1) die("usage", 64);
  IMMDevice *dev; IAudioClient *ac; IAudioCaptureClient *cc;
  if (FAILED(IMMDeviceEnumerator_GetDevice(en, argv[1], &dev))) die("no-device", 2);
  WAVEFORMATEX *f = mix(dev, &ac, &hr); if (!f) { if (hr == AUDCLNT_E_DEVICE_INVALIDATED) die("no-device", 2); hr_die(hr); }
  if (ch > f->nChannels) die("no-channel", 3);
  int isf = f->wFormatTag == WAVE_FORMAT_IEEE_FLOAT || (f->wFormatTag == WAVE_FORMAT_EXTENSIBLE && ((WAVEFORMATEXTENSIBLE *)f)->SubFormat.Data1 == WAVE_FORMAT_IEEE_FLOAT);
  int bytes = f->nBlockAlign / f->nChannels; fmt_t t = isf ? F32 : bytes == 2 ? S16 : bytes == 3 ? S24 : S32;
  if (FAILED(hr = IAudioClient_Initialize(ac, AUDCLNT_SHAREMODE_SHARED, 0, 2000000, 0, f, NULL))) hr_die(hr);
  if (FAILED(hr = IAudioClient_GetService(ac, &IID_IAudioCaptureClient, (void **)&cc))) hr_die(hr);
  CreateThread(NULL, 0, watch, NULL, 0, NULL);
  if (FAILED(hr = IAudioClient_Start(ac))) hr_die(hr);
  static resamp_t r; rs_init(&r, f->nSamplesPerSec);
  static int16_t o[1600]; int n = 0;
  for (;;) {
    UINT32 len; if (FAILED(hr = IAudioCaptureClient_GetNextPacketSize(cc, &len))) hr_die(hr);
    if (!len) { if (n) { out(o, n * 2); n = 0; } Sleep(10); continue; }
    BYTE *p; UINT32 k; DWORD fl; if (FAILED(hr = IAudioCaptureClient_GetBuffer(cc, &p, &k, &fl, NULL, NULL))) hr_die(hr);
    for (UINT32 i = 0; i < k; i++) {
      n += rs_push(&r, fl & AUDCLNT_BUFFERFLAGS_SILENT ? 0 : pick(p + i * f->nBlockAlign, bytes, t, ch - 1), o + n, 1600 - n);
      if (n > 1500) { out(o, n * 2); n = 0; }
    }
    IAudioCaptureClient_ReleaseBuffer(cc, k);
  }
}
