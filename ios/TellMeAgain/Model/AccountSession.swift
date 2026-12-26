import Combine
import Foundation
import Security

@MainActor protocol AccountVault {
    func load() throws -> AccountCredential?
    func save(_ credential: AccountCredential) throws
    func clear() throws
}

struct KeychainAccountVault: AccountVault {
    // The non-identifying flag prevents an old Keychain item from unlocking the app if
    // the device could not remove it after a server revocation or local sign-out.
    private let revokedKey = "nativeAccountCredentialRevoked"
    private var query: [String: Any] {
        [kSecClass as String: kSecClassGenericPassword,
         kSecAttrService as String: "app.tellagain.ios.account",
         kSecAttrAccount as String: "email-session",
         kSecAttrSynchronizable as String: false]
    }

    func load() throws -> AccountCredential? {
        if UserDefaults.standard.bool(forKey: revokedKey) { return nil }
        var request = query
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var result: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &result)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = result as? Data,
              let stored = try? JSONDecoder().decode(AccountCredential.self, from: data) else { throw AccountError.secureStorage }
        return stored
    }

    func save(_ credential: AccountCredential) throws {
        let value = try JSONEncoder().encode(credential)
        let attributes: [String: Any] = [kSecValueData as String: value, kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        var item = query
        attributes.forEach { item[$0.key] = $0.value }
        let status = SecItemAdd(item as CFDictionary, nil)
        if status == errSecDuplicateItem {
            guard SecItemUpdate(query as CFDictionary, attributes as CFDictionary) == errSecSuccess else { throw AccountError.secureStorage }
        } else if status != errSecSuccess { throw AccountError.secureStorage }
        UserDefaults.standard.set(false, forKey: revokedKey)
    }

    func clear() throws {
        UserDefaults.standard.set(true, forKey: revokedKey)
        let status = SecItemDelete(query as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else { throw AccountError.secureStorage }
    }
}

/// A separate account lifetime; nothing here owns or edits the local family library.
@MainActor final class AccountSession: ObservableObject {
    @Published private(set) var credential: AccountCredential?
    @Published private(set) var pendingEmail: String?
    @Published private(set) var busy = false
    @Published private(set) var offline = false
    @Published private(set) var error: String?
    @Published private(set) var checkedAt = Date()
    private let service: AccountService
    private let vault: AccountVault

    init(service: AccountService = NativeAccountClient(), vault: AccountVault? = nil) {
        self.service = service
        self.vault = vault ?? KeychainAccountVault()
        do { credential = try self.vault.load() }
        catch { self.error = error.localizedDescription }
    }

    var canCreate: Bool { credential?.valid() == true }
    var email: String? { credential?.user.email }

    static func normalizedEmail(_ input: String) -> String {
        input.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
    }

    func sendCode(email rawEmail: String, acceptedTerms: Bool) async {
        guard !busy else { return }
        error = nil
        let email = Self.normalizedEmail(rawEmail)
        guard acceptedTerms else { error = AccountError.consentRequired.localizedDescription; return }
        guard email.count <= 254,
              email.range(of: "^[^@\\s]{1,64}@[^@\\s]{1,190}\\.[^@\\s]{2,}$", options: .regularExpression) != nil else {
            error = AccountError.invalidEmail.localizedDescription
            return
        }
        busy = true
        defer { busy = false }
        do {
            try await service.sendCode(email: email)
            pendingEmail = email
        } catch { self.error = error.localizedDescription }
    }

    func resetCode() {
        guard !busy else { return }
        pendingEmail = nil
        error = nil
    }

    func verify(code raw: String, acceptedTerms: Bool) async {
        guard !busy, let email = pendingEmail else { return }
        error = nil
        guard acceptedTerms else { error = AccountError.consentRequired.localizedDescription; return }
        let code = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard code.range(of: "^[0-9]{6}$", options: .regularExpression) != nil else {
            error = AccountError.invalidCode.localizedDescription; return
        }
        busy = true
        defer { busy = false }
        do {
            let signedIn = try await service.verify(email: email, code: code)
            guard signedIn.valid(), signedIn.user.email.lowercased() == email else { throw AccountError.badReply }
            try vault.save(signedIn)
            credential = signedIn
            pendingEmail = nil
            offline = false
        } catch { self.error = error.localizedDescription }
    }

    /// Re-check revocation when online. Offline failures never masquerade as account deletion.
    /// A previously verified, unexpired device credential still permits local recording offline.
    func refresh() async {
        guard !busy, let saved = credential else { return }
        checkedAt = Date()
        guard saved.valid() else { return }
        busy = true
        defer { busy = false }
        do {
            let user = try await service.currentUser(token: saved.token)
            guard user.email.lowercased() == saved.user.email.lowercased() else { throw AccountError.invalidSession }
            offline = false
        } catch AccountError.invalidSession {
            // The server rejected this credential. Never continue with a stale authenticated state.
            credential = nil
            do { try vault.clear() } catch { self.error = error.localizedDescription }
        } catch {
            offline = true
        }
    }

    func signOut() async {
        guard !busy else { return }
        error = nil
        let token = credential?.token
        busy = true
        defer { busy = false }
        do {
            // First remove local access, even offline. A failed network revocation is reported distinctly.
            try vault.clear()
            credential = nil
            pendingEmail = nil
        } catch {
            credential = nil
            pendingEmail = nil
            self.error = error.localizedDescription
        }
        if let token {
            do { try await service.end(token: token, delete: false) }
            catch AccountError.invalidSession { }
            catch { self.error = "Signed out on this phone. The server session couldn’t be closed and will expire." }
        }
    }

    /// Delete only after a confirmed server response. An invalid/expired session is not a deletion receipt.
    func deleteAccount() async {
        guard !busy, let saved = credential, saved.valid() else {
            error = AccountError.invalidSession.localizedDescription; return
        }
        error = nil
        busy = true
        defer { busy = false }
        do {
            try await service.end(token: saved.token, delete: true)
            credential = nil
            pendingEmail = nil
            do { try vault.clear() }
            catch { self.error = "Account deleted. The phone couldn’t clear its expired sign-in." }
        } catch AccountError.invalidSession {
            credential = nil
            pendingEmail = nil
            try? vault.clear()
            self.error = "Sign in again to delete your account."
        } catch {
            self.error = error.localizedDescription
        }
    }
}
