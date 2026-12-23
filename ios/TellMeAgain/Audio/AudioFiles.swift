import AVFoundation
import Foundation

/// Recordings are written as uncompressed CAF while someone is speaking. If the app is stopped mid-answer, the file's
/// header may still say the audio is empty; `CAFRepair` sets the length from what actually reached the disk, so no take is lost.
enum CAFRepair {
    enum Failure: Error { case notCAF, noData }

    /// Returns true if the header was changed.
    @discardableResult
    static func repair(_ url: URL, bytesPerFrame: Int = 2) throws -> Bool {
        let h = try FileHandle(forUpdating: url)
        defer { try? h.close() }
        let fileLength = try h.seekToEnd()
        try h.seek(toOffset: 0)
        guard let head = try h.read(upToCount: 8), head.count == 8, head.prefix(4) == Data("caff".utf8) else { throw Failure.notCAF }
        var offset: UInt64 = 8
        while offset + 12 <= fileLength {
            try h.seek(toOffset: offset)
            guard let ch = try h.read(upToCount: 12), ch.count == 12 else { break }
            let type = String(decoding: ch.prefix(4), as: UTF8.self)
            let size = ch.suffix(8).reduce(UInt64(0)) { $0 << 8 | UInt64($1) }
            let start = offset + 12
            if type == "data" {
                // Audio data begins after a 4-byte edit count; keep only whole frames.
                guard fileLength >= start + 4 else { throw Failure.noData }
                let audio = (fileLength - start - 4) / UInt64(bytesPerFrame) * UInt64(bytesPerFrame)
                let real = audio + 4
                if size == real { return false }
                if start + real < fileLength { try h.truncate(atOffset: start + real) }
                try h.seek(toOffset: offset + 4)
                var be = real.bigEndian
                try h.write(contentsOf: Data(bytes: &be, count: 8))
                try h.synchronize()
                return true
            }
            if size == UInt64.max { break }
            offset = start + size
        }
        throw Failure.noData
    }
}

enum AudioFiles {
    /// While recording: 16-bit mono PCM at 24 kHz, about 2.9 MB a minute. Uncompressed, so it survives the app being stopped.
    static let recordSettings: [String: Any] = [
        AVFormatIDKey: kAudioFormatLinearPCM,
        AVSampleRateKey: 24_000,
        AVNumberOfChannelsKey: 1,
        AVLinearPCMBitDepthKey: 16,
        AVLinearPCMIsFloatKey: false,
        AVLinearPCMIsBigEndianKey: false,
    ]

    /// Kept on the phone and sent for transcription: AAC in .m4a, about half a megabyte a minute.
    static let keepSettings: [String: Any] = [
        AVFormatIDKey: kAudioFormatMPEG4AAC,
        AVSampleRateKey: 24_000,
        AVNumberOfChannelsKey: 1,
        AVEncoderBitRateKey: 64_000,
    ]

    /// Compresses a finished (or repaired) recording. Returns its length in seconds.
    static func compress(_ source: URL, to dest: URL) throws -> TimeInterval {
        let input = try AVAudioFile(forReading: source)
        try? FileManager.default.removeItem(at: dest)
        let fmt = input.processingFormat
        var seconds: TimeInterval = 0
        do {
            let output = try AVAudioFile(forWriting: dest, settings: keepSettings, commonFormat: fmt.commonFormat, interleaved: fmt.isInterleaved)
            guard let buf = AVAudioPCMBuffer(pcmFormat: fmt, frameCapacity: 24_000) else { throw CAFRepair.Failure.noData }
            while input.framePosition < input.length {
                try input.read(into: buf)
                if buf.frameLength == 0 { break }
                try output.write(from: buf)
            }
            seconds = Double(input.length) / fmt.sampleRate
        } // the output file is finished when it goes out of scope
        return seconds
    }

    static func duration(of url: URL) -> TimeInterval {
        guard let f = try? AVAudioFile(forReading: url) else { return 0 }
        return Double(f.length) / f.processingFormat.sampleRate
    }
}
