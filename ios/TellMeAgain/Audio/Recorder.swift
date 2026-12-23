import AVFoundation
import Combine
import Foundation

/// Records one answer at a time. The audio session is set for background audio, so recording carries on with the screen locked.
@MainActor
final class Recorder: NSObject, ObservableObject {
    @Published private(set) var isRecording = false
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

    func start(to url: URL) throws {
        let session = AVAudioSession.sharedInstance()
        try session.setCategory(.playAndRecord, mode: .spokenAudio, options: [.defaultToSpeaker, .allowBluetoothHFP])
        try session.setActive(true)
        let r = try AVAudioRecorder(url: url, settings: AudioFiles.recordSettings)
        r.isMeteringEnabled = true
        guard r.record() else { throw RecorderError.couldNotStart }
        recorder = r
        isRecording = true
        elapsed = 0
        timer = Timer.scheduledTimer(withTimeInterval: 0.1, repeats: true) { [weak self] _ in
            Task { @MainActor in self?.tick() }
        }
        observers.append(NotificationCenter.default.addObserver(forName: AVAudioSession.interruptionNotification, object: session, queue: .main) { [weak self] n in
            guard let raw = n.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt, AVAudioSession.InterruptionType(rawValue: raw) == .began else { return }
            Task { @MainActor in self?.interrupted() }
        })
    }

    /// Stops and closes the file. Returns the take's length in seconds.
    @discardableResult
    func stop() -> TimeInterval {
        let t = recorder?.currentTime ?? elapsed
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
