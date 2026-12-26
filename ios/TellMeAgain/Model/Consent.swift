import Foundation

/// Consent to send anything off the phone, as js/privacy.js keeps it: given and withdrawn with a time, tied to a notice version.
struct Consent: Codable, Equatable {
    static let version = "2026-12-26.2"

    var transcribe = false
    var write = false
    var givenAt: Date?
    var withdrawnAt: Date?
    var noticeVersion: String?

    /// Write-up needs both: the audio goes to speech-to-text, then the words go to the story writer.
    var canWriteUp: Bool { transcribe && write && noticeVersion == Self.version }

    mutating func grant(now: Date = Date()) {
        transcribe = true; write = true; givenAt = now; withdrawnAt = nil; noticeVersion = Self.version
    }

    mutating func withdraw(now: Date = Date()) {
        transcribe = false; write = false; withdrawnAt = now
    }
}
