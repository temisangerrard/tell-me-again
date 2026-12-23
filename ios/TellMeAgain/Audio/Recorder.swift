import AVFoundation
import Combine
import Foundation

/// Records one answer at a time. The audio session is set for background audio, so recording carries on with the screen locked.
@MainActor
final class Recorder: NSObject, ObservableObject {
    @Published private(set) var isRecording = false
    @Published private(set) var isStarting = false
    @Published private(set) var elapsed: TimeInterval = 0
    /// 0...1, for the level ring.
    @Published private(set) var level: Double = 0

    /// Called when a take ends on its own (a phone call, another app taking the microphone).
    var onInterrupted: (() -> Void)?

    private var recorder: AVAudioRecorder?
    private var timer: Timer?
    private var observers: [NSObjectProtocol] = []

    static func requestPermission() async -> Bool {
        await withCheckedContinuation { c in
            AVAudioApplication.requestRecordPermission { c.resume(returning: $0) }
        }
    }

    /// Starts a take. The microphone can take a moment to answer, so it starts away from the main thread and the screen keeps responding.
    func start(to url: URL) async throws {
        isStarting = true
        defer { isStarting = false }
        #if DEBUG
        if let sample = Self.nextSample() {
            try FileManager.default.copyItem(at: sample, to: url)
            sampleURL = url; sampleStart = Date()
            began()
            return
        }
        #endif
        let r = try await Task.detached { () throws -> AVAudioRecorder in
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker, .allowBluetoothHFP])
            try session.setActive(true)
            let r = try AVAudioRecorder(url: url, settings: AudioFiles.recordSettings)
            r.isMeteringEnabled = true
            guard r.record() else { throw RecorderError.couldNotStart }
            return r
        }.value
        recorder = r
        began()
    }

    private func began() {
        isRecording = true
        elapsed = 0
        timer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
        observers.append(NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: AVAudioSession.sharedInstance(), queue: .main) { [weak self] n in
            guard let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
            Task { @MainActor in self?.interrupted() }
        })
    }

    #if DEBUG
    /// Debug builds only: TMA_SAMPLE_AUDIO names a folder of 24 kHz mono 16-bit .caf files that stands in for the microphone,
    /// the next unused file (by name) for each take, so a full interview can be run in a Simulator with no microphone.
    /// Everything after the take (compressing, transcribing, the names check, the story) is the real path.
    private static var usedSamples = Set<String>()
    private static func nextSample() -> URL? {
        guard let dir = ProcessInfo.processInfo.environment["TMA_SAMPLE_AUDIO"] else { return nil }
        let files = ((try? FileManager.default.contentsOfDirectory(atPath: dir)) ?? []).filter { $0.hasSuffix(".caf") }.sorted()
        guard let f = files.first(where: { !usedSamples.contains($0) }) else { return nil }
        usedSamples.insert(f)
        return URL(fileURLWithPath: dir).appendingPathComponent(f)
    }
    #endif
    private var sampleURL: URL?
    private var sampleStart = Date()

    /// Stops and closes the file. Returns the take's length in seconds.
    @discardableResult
    func stop() -> TimeInterval {
        var t = recorder?.currentTime ?? elapsed
        if let u = sampleURL { t = AudioFiles.duration(of: u); sampleURL = nil }
        recorder?.stop()
        recorder = nil
        timer?.invalidate(); timer = nil
        observers.forEach(NotificationCenter.default.removeObserver); observers = []
        isRecording = false
        level = 0
        try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation)
        return t
    }

    private func interrupted() {
        guard isRecording else { return }
        onInterrupted?()
    }

    private func tick() {
        if sampleURL != nil { elapsed = Date().timeIntervalSince(sampleStart); level = 0.5 + 0.3 * sin(elapsed * 5); return }
        guard let r = recorder else { return }
        elapsed = r.currentTime
        r.updateMeters()
        let db = Double(r.averagePower(forChannel: 0)) // -160...0
        level = max(0, min(1, (db + 50) / 50))
    }
}

enum RecorderError: LocalizedError {
    case couldNotStart, noPermission
    var errorDescription: String? {
        switch self {
        case .couldNotStart: return "The microphone didn't start. Try again."
        case .noPermission: return "Tell Me Again needs the microphone to record. Turn it on in Settings, under Tell Me Again."
        }
    }
}
