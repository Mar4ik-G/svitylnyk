// Помічник Світильника для macOS: бере один канал із багатоканального звукового входу.
// Chromium віддає лише канали 1–2, а на X-USB мікрофон кафедри може бути, наприклад, на 16-му.
//   audiotap list               → JSON зі списком входів
//   audiotap <uid> <канал з 1>  → сирий звук у stdout: 16 кГц, моно, s16le
// Завершується сам, коли програма закриває stdin або від'єднали пристрій.
import AVFoundation
import CoreAudio
import Foundation

func addr(_ s: AudioObjectPropertySelector, _ scope: AudioObjectPropertyScope = kAudioObjectPropertyScopeGlobal) -> AudioObjectPropertyAddress {
  AudioObjectPropertyAddress(mSelector: s, mScope: scope, mElement: kAudioObjectPropertyElementMain)
}
func str(_ id: AudioObjectID, _ s: AudioObjectPropertySelector) -> String {
  var a = addr(s), size = UInt32(MemoryLayout<CFString?>.size), v: Unmanaged<CFString>?
  return AudioObjectGetPropertyData(id, &a, 0, nil, &size, &v) == noErr ? (v?.takeRetainedValue() as String? ?? "") : ""
}
func inputs(_ id: AudioObjectID) -> Int {
  var a = addr(kAudioDevicePropertyStreamConfiguration, kAudioObjectPropertyScopeInput), size: UInt32 = 0
  guard AudioObjectGetPropertyDataSize(id, &a, 0, nil, &size) == noErr, size > 0 else { return 0 }
  let p = UnsafeMutableRawPointer.allocate(byteCount: Int(size), alignment: 16); defer { p.deallocate() }
  guard AudioObjectGetPropertyData(id, &a, 0, nil, &size, p) == noErr else { return 0 }
  return UnsafeMutableAudioBufferListPointer(p.assumingMemoryBound(to: AudioBufferList.self)).reduce(0) { $0 + Int($1.mNumberChannels) }
}
func devices() -> [AudioObjectID] {
  var a = addr(kAudioHardwarePropertyDevices), size: UInt32 = 0
  let sys = AudioObjectID(kAudioObjectSystemObject)
  guard AudioObjectGetPropertyDataSize(sys, &a, 0, nil, &size) == noErr else { return [] }
  var ids = [AudioObjectID](repeating: 0, count: Int(size) / MemoryLayout<AudioObjectID>.size)
  return AudioObjectGetPropertyData(sys, &a, 0, nil, &size, &ids) == noErr ? ids : []
}
func die(_ m: String, _ code: Int32) -> Never { FileHandle.standardError.write((m + "\n").data(using: .utf8)!); exit(code) }

let args = CommandLine.arguments
if args.count == 2, args[1] == "list" {
  let l = devices().compactMap { id -> [String: Any]? in let n = inputs(id); return n > 0 ? ["uid": str(id, kAudioDevicePropertyDeviceUID), "name": str(id, kAudioObjectPropertyName), "channels": n] : nil }
  FileHandle.standardOutput.write(try! JSONSerialization.data(withJSONObject: l)); exit(0)
}
guard args.count == 3, let ch = Int(args[2]), ch > 0 else { die("usage", 64) }
guard let dev = devices().first(where: { str($0, kAudioDevicePropertyDeviceUID) == args[1] }) else { die("no-device", 2) }
guard ch <= inputs(dev) else { die("no-channel", 3) }

let gate = DispatchSemaphore(value: 0); var allowed = false
AVCaptureDevice.requestAccess(for: .audio) { allowed = $0; gate.signal() }
gate.wait()
if !allowed { die("no-permission", 4) }

var rate = 48000.0, rs = UInt32(MemoryLayout<Double>.size), ra = addr(kAudioDevicePropertyNominalSampleRate)
AudioObjectGetPropertyData(dev, &ra, 0, nil, &rs, &rate)
let inFmt = AVAudioFormat(commonFormat: .pcmFormatFloat32, sampleRate: rate, channels: 1, interleaved: false)!
let outFmt = AVAudioFormat(commonFormat: .pcmFormatInt16, sampleRate: 16000, channels: 1, interleaved: true)!
let conv = AVAudioConverter(from: inFmt, to: outFmt)!
let work = DispatchQueue(label: "convert")
signal(SIGPIPE, SIG_IGN)

var proc: AudioDeviceIOProcID?
let st = AudioDeviceCreateIOProcIDWithBlock(&proc, dev, nil) { _, input, _, _, _ in
  // CoreAudio віддає float32; канали можуть лежати в одному потоці або в кількох
  var skip = ch - 1
  for b in UnsafeMutableAudioBufferListPointer(UnsafeMutablePointer(mutating: input)) {
    let n = Int(b.mNumberChannels)
    if skip >= n { skip -= n; continue }
    guard let data = b.mData, n > 0 else { return }
    let frames = Int(b.mDataByteSize) / 4 / n, src = data.assumingMemoryBound(to: Float32.self)
    guard frames > 0, let buf = AVAudioPCMBuffer(pcmFormat: inFmt, frameCapacity: AVAudioFrameCount(frames)) else { return }
    buf.frameLength = AVAudioFrameCount(frames)
    let dst = buf.floatChannelData![0]
    for i in 0..<frames { dst[i] = src[i * n + skip] }
    work.async {
      guard let out = AVAudioPCMBuffer(pcmFormat: outFmt, frameCapacity: AVAudioFrameCount(Double(frames) * 16000 / rate) + 32) else { return }
      var fed = false
      conv.convert(to: out, error: nil) { _, s in if fed { s.pointee = .noDataNow; return nil }; fed = true; s.pointee = .haveData; return buf }
      var left = Int(out.frameLength) * 2, p = UnsafeRawPointer(out.int16ChannelData![0])
      while left > 0 { let w = write(1, p, left); if w <= 0 { exit(0) }; left -= w; p += w }
    }
    return
  }
}
guard st == noErr, let proc = proc, AudioDeviceStart(dev, proc) == noErr else { die("start-failed", 5) }

var alive = addr(kAudioDevicePropertyDeviceIsAlive)
AudioObjectAddPropertyListenerBlock(dev, &alive, nil) { _, _ in die("device-lost", 6) }
Thread.detachNewThread { while !FileHandle.standardInput.availableData.isEmpty {}; exit(0) }
dispatchMain()
