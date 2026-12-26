import Foundation
import CryptoKit
import CommonCrypto

enum ProtectedBackup {
    private struct Envelope: Codable {
        let app: String, sealed: Bool, version: Int, kdf: String, iter: Int
        let salt: Data, iv: Data, data: Data
    }
    enum Failure: LocalizedError {
        case invalid, password, key
        var errorDescription: String? {
            switch self {
            case .invalid: return "This isn't a valid protected backup."
            case .password: return "Use the backup's passphrase (at least 8 characters)."
            case .key: return "That passphrase couldn't open this backup."
            }
        }
    }
    private struct Marker: Decodable { var sealed: Bool }
    static func isProtected(_ data: Data) -> Bool {
        (try? JSONDecoder().decode(Marker.self, from: data))?.sealed == true
    }
    private static func derive(_ pass: String, salt: Data, rounds: Int) throws -> SymmetricKey {
        guard pass.utf16.count >= 8 else { throw Failure.password }
        let password = Array(pass.precomposedStringWithCompatibilityMapping.utf8)
        var key = Data(count: 32)
        let keySize = key.count
        let result = key.withUnsafeMutableBytes { out in
            salt.withUnsafeBytes { bytes in
                password.withUnsafeBytes { input in
                    CCKeyDerivationPBKDF(CCPBKDFAlgorithm(kCCPBKDF2),
                        input.bindMemory(to: Int8.self).baseAddress, password.count,
                        bytes.bindMemory(to: UInt8.self).baseAddress, salt.count,
                        CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), UInt32(rounds),
                        out.bindMemory(to: UInt8.self).baseAddress, keySize)
                }
            }
        }
        guard result == kCCSuccess else { throw Failure.key }
        return SymmetricKey(data: key)
    }
    static func seal(_ data: Data, passphrase: String) throws -> Data {
        var rng = SystemRandomNumberGenerator()
        let salt = Data((0..<16).map { _ in UInt8.random(in: 0...255, using: &rng) })
        let box = try AES.GCM.seal(data, using: derive(passphrase, salt: salt, rounds: 600_000))
        let envelope = Envelope(app:"Tell Me Again", sealed:true, version:1, kdf:"PBKDF2-SHA256", iter:600_000,
            salt:salt, iv:Data(box.nonce), data:box.ciphertext + box.tag)
        let encoded = try JSONEncoder().encode(envelope)
        guard encoded.count <= LibraryBackup.maximumFileBytes else { throw LibraryError.invalidBackup }
        return encoded
    }
    static func open(_ data: Data, passphrase: String) throws -> Data {
        guard data.count <= LibraryBackup.maximumFileBytes else { throw LibraryError.invalidBackup }
        let envelope = try JSONDecoder().decode(Envelope.self, from: data)
        guard envelope.app == "Tell Me Again", envelope.sealed, envelope.version == 1, envelope.kdf == "PBKDF2-SHA256",
            (100_000...5_000_000).contains(envelope.iter), envelope.salt.count == 16,
            envelope.iv.count == 12, envelope.data.count >= 16 else { throw Failure.invalid }
        do {
            let box = try AES.GCM.SealedBox(combined: envelope.iv + envelope.data)
            return try AES.GCM.open(box, using: derive(passphrase, salt: envelope.salt, rounds: envelope.iter))
        } catch let error as Failure { throw error }
        catch { throw Failure.key }
    }
}
