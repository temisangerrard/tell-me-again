import Foundation

/// iOS Data Protection for the family library, and no automatic iCloud/device backup of private family files.
enum LibraryDisk {
    static func createDirectory(_ url: URL, excludeFromBackup: Bool = false) throws {
        #if os(iOS)
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true,
            attributes: [.protectionKey: FileProtectionType.completeUntilFirstUserAuthentication])
        if excludeFromBackup {
            var protectedURL = url
            var values = URLResourceValues()
            values.isExcludedFromBackup = true
            try protectedURL.setResourceValues(values)
        }
        #else
        try FileManager.default.createDirectory(at: url, withIntermediateDirectories: true)
        #endif
    }
    static func write(_ data: Data, to url: URL) throws {
        #if os(iOS)
        try data.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        #else
        try data.write(to: url, options: .atomic)
        #endif
    }
}
