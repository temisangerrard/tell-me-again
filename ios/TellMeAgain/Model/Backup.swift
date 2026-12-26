import Foundation

/// One portable, local file, including audio. Paths are validated before anything touches the current library.
struct LibraryBackup: Codable {
    struct File: Codable { var path: String; var data: Data }
    static let maximumFileBytes = 350_000_000
    var version = 1
    var madeAt: Date
    var files: [File]

    var revisions: [String: String] {
        var result: [String: String] = [:]
        for file in files where file.path.hasSuffix("/interview.json") {
            if let iv = try? JSONDecoder.iso.decode(Interview.self, from: file.data), let revision = iv.revision {
                result[iv.id.uuidString] = revision.uuidString
            }
        }
        return result
    }

    func validate() throws {
        guard version == 1, files.count < 10000, files.reduce(0, { $0 + $1.data.count }) < 250_000_000 else { throw LibraryError.invalidBackup }
        var paths = Set<String>()
        for f in files {
            let parts = f.path.split(separator: "/", omittingEmptySubsequences: false).map(String.init)
            guard paths.insert(f.path).inserted else { throw LibraryError.invalidBackup }
            if f.path == "family.json" { continue }
            guard parts.count == 3, parts[0] == "interviews", UUID(uuidString: parts[1]) != nil else { throw LibraryError.invalidBackup }
            let leaf = parts[2]
            guard leaf == "interview.json" || leaf == "photo.jpg" ||
                    (["m4a", "caf"].contains((leaf as NSString).pathExtension) && UUID(uuidString: (leaf as NSString).deletingPathExtension) != nil)
            else { throw LibraryError.invalidBackup }
        }
        guard files.contains(where: { $0.path == "family.json" }) else { throw LibraryError.invalidBackup }
        struct FamilyFile: Decodable { var family: Family; var consent: Consent }
        guard let family = files.first(where: { $0.path == "family.json" }), (try? JSONDecoder.iso.decode(FamilyFile.self, from: family.data)) != nil else { throw LibraryError.invalidBackup }
        for f in files where f.path.hasSuffix("/interview.json") {
            let iv = try JSONDecoder.iso.decode(Interview.self, from: f.data)
            guard f.path == "interviews/\(iv.id.uuidString)/interview.json", iv.photoFile == nil || iv.photoFile == "photo.jpg" else { throw LibraryError.invalidBackup }
            if iv.photoFile != nil, !paths.contains("interviews/\(iv.id)/photo.jpg") { throw LibraryError.invalidBackup }
            for a in iv.savedAnswers {
                guard paths.contains("interviews/\(iv.id)/\(a.audioFile)") else { throw LibraryError.invalidBackup }
            }
        }
    }
}

extension Store {
    func makeBackup() throws -> LibraryBackup {
        guard !writing.values.contains(where: \.active) else { throw BackupError.writing }
        var files: [LibraryBackup.File] = []
        let enumerator = FileManager.default.enumerator(at: root, includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey])
        while let url = enumerator?.nextObject() as? URL {
            let values = try url.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey])
            guard values.isRegularFile == true, values.isSymbolicLink != true else { continue }
            let path = String(url.standardizedFileURL.path.dropFirst(root.standardizedFileURL.path.count + 1))
            guard path == "family.json" || path.hasPrefix("interviews/") else { continue }
            files.append(.init(path: path, data: try Data(contentsOf: url)))
        }
        let snapshot = LibraryBackup(madeAt: Date(), files: files)
        try snapshot.validate()
        return snapshot
    }

    func markBackupSaved(_ date: Date, revisions: [String: String]? = nil) {
        lastBackup = date
        backedUpRevisions = revisions ?? Dictionary(uniqueKeysWithValues: library.compactMap { iv in iv.revision.map { (iv.id.uuidString, $0.uuidString) } })
        if let data = try? JSONEncoder.iso.encode(BackupStatus(date: date, revisions: backedUpRevisions)) {
            try? LibraryDisk.write(data, to: root.appendingPathComponent("backup-date.json"))
        }
    }

    func restoreBackup(_ backup: LibraryBackup) throws {
        guard writingTasks.isEmpty else { throw BackupError.writing }
        try backup.validate()
        let fm = FileManager.default
        let stage = root.deletingLastPathComponent().appendingPathComponent("restore-" + UUID().uuidString)
        try LibraryDisk.createDirectory(stage, excludeFromBackup: true)
        try LibraryDisk.createDirectory(stage.appendingPathComponent("interviews"))
        defer { try? fm.removeItem(at: stage) }
        for file in backup.files {
            let url = stage.appendingPathComponent(file.path)
            try LibraryDisk.createDirectory(url.deletingLastPathComponent())
            if file.path == "family.json" {
                // Withdraw consent on disk BEFORE the library becomes active, even if the app closes mid-restore.
                var family = try JSONDecoder.iso.decode(FamilyDisk.self, from: file.data)
                family.consent.withdraw()
                try LibraryDisk.write(JSONEncoder.iso.encode(family), to: url)
            } else {
                try LibraryDisk.write(file.data, to: url)
            }
        }
        _ = try fm.replaceItemAt(root, withItemAt: stage)
        try LibraryDisk.createDirectory(root, excludeFromBackup: true)
        load()
        lastBackup = nil
        backedUpRevisions = [:]
    }
}

struct BackupStatus: Codable { var date: Date; var revisions: [String: String] }

enum BackupError: LocalizedError {
    case writing
    var errorDescription: String? { "Let the current story finish writing before saving or restoring a backup." }
}
