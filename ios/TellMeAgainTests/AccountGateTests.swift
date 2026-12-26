import Foundation
import Testing
@testable import TellMeAgain

private let fakeEmail = "fictional@example.test"
private let fakeToken = String(repeating: "a", count: 32) + "." + String(repeating: "b", count: 64)
private let fakeUser = AccountUser(email: fakeEmail, created: 1, owner: false)

@MainActor private final class MemoryVault: AccountVault {
    var value: AccountCredential?
    var failSave = false
    init(_ value: AccountCredential? = nil) { self.value = value }
    func load() throws -> AccountCredential? { value }
    func save(_ credential: AccountCredential) throws {
        if failSave { throw AccountError.secureStorage }
        value = credential
    }
    func clear() throws { value = nil }
}
private func fakeCredential(expires: Date = Date().addingTimeInterval(3600)) -> AccountCredential {
    AccountCredential(user: fakeUser, token: fakeToken, expires: expires, termsVersion: AccountCredential.currentTermsVersion)
}

@MainActor private final class MemoryAccountService: AccountService {
    var starts: [String] = []
    var verifies: [String] = []
    var deletes = 0
    var logouts = 0
    var failure: AccountError?
    func sendCode(email: String) async throws {
        starts.append(email)
        if let failure { throw failure }
    }
    func verify(email: String, code: String) async throws -> AccountCredential {
        verifies.append(code)
        if let failure { throw failure }
        return fakeCredential()
    }
    func currentUser(token: String) async throws -> AccountUser {
        if let failure { throw failure }
        return fakeUser
    }
    func end(token: String, delete: Bool) async throws {
        if delete { deletes += 1 } else { logouts += 1 }
        if let failure { throw failure }
    }
}

@MainActor struct AccountGateTests {
    @Test func freshGateRejectsCreationBeforeVerificationAndAcknowledgement() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let service = MemoryAccountService(), vault = MemoryVault()
        let account = AccountSession(service: service, vault: vault)
        let store = Store(root: root, account: account)
        let person = Person(name: "Fictional relative", rel: "parent")
        #expect(!store.canCreate)
        let refused = store.startInterview(teller: person, myName: "Fictional tester")
        #expect(refused == nil)
        #expect(throws: AccountError.invalidSession) { _ = try store.saveOwnStory(title: "Fictional", text: "A story.", photo: nil) }
        await account.sendCode(email: fakeEmail, acceptedTerms: false)
        #expect(service.starts.isEmpty)
        await account.sendCode(email: " FICTIONAL@EXAMPLE.TEST ", acceptedTerms: true)
        #expect(service.starts == [fakeEmail])
        #expect(!store.canCreate)
        await account.verify(code: "123456", acceptedTerms: false)
        #expect(service.verifies.isEmpty)
        await account.verify(code: "123456", acceptedTerms: true)
        #expect(store.canCreate)
        #expect(vault.value?.user.email == fakeEmail)
        let allowed = store.startInterview(teller: person, myName: "Fictional tester")
        #expect(allowed != nil)
    }

    @Test func keychainFailureNeverUnlocksGate() async {
        let service = MemoryAccountService(), vault = MemoryVault()
        vault.failSave = true
        let account = AccountSession(service: service, vault: vault)
        await account.sendCode(email: fakeEmail, acceptedTerms: true)
        await account.verify(code: "123456", acceptedTerms: true)
        #expect(!account.canCreate)
        #expect(vault.value == nil)
    }

    @Test func validOfflineCredentialPermitsLocalRecordingButRevocationAndExpiryBlockIt() async {
        let service = MemoryAccountService(), vault = MemoryVault(fakeCredential())
        let account = AccountSession(service: service, vault: vault)
        service.failure = .network
        await account.refresh()
        #expect(account.canCreate)
        #expect(account.offline)
        service.failure = .invalidSession
        await account.refresh()
        #expect(!account.canCreate)
        #expect(vault.value == nil)
        let expired = AccountSession(service: service, vault: MemoryVault(fakeCredential(expires: .distantPast)))
        #expect(!expired.canCreate)
    }

    @Test func failedDeletionDoesNotClaimSuccessAndLogoutKeepsLocalLibrary() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let service = MemoryAccountService(), vault = MemoryVault(fakeCredential())
        let account = AccountSession(service: service, vault: vault)
        let store = Store(root: root, account: account)
        store.family.myName = "Fictional tester"
        let id = try store.saveOwnStory(title: "A memory", text: "My fictional story.", photo: nil)
        let original = try Data(contentsOf: store.dir(id).appendingPathComponent("interview.json"))
        service.failure = .network
        await account.deleteAccount()
        #expect(account.canCreate)
        #expect(vault.value != nil)
        #expect(account.error != nil)
        await account.signOut()
        #expect(!account.canCreate)
        #expect(vault.value == nil)
        #expect(account.error != nil) // server revocation was not confirmed
        #expect(store.library.first?.id == id)
        let disk = try Data(contentsOf: store.dir(id).appendingPathComponent("interview.json"))
        #expect(disk == original)
        let backup = try store.makeBackup()
        #expect(!backup.files.isEmpty)
    }

    @Test func confirmedAccountDeletionDoesNotDeleteExistingStoryOrBackup() async throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let service = MemoryAccountService(), vault = MemoryVault(fakeCredential())
        let account = AccountSession(service: service, vault: vault)
        let store = Store(root: root, account: account)
        store.family.myName = "Fictional tester"
        let id = try store.saveOwnStory(title: "A memory", text: "A fictional story.", photo: nil)
        await account.deleteAccount()
        #expect(service.deletes == 1)
        #expect(!store.canCreate)
        #expect(vault.value == nil)
        #expect(store.library.first?.id == id)
        let backup = try store.makeBackup()
        #expect(!backup.files.isEmpty)
        let recovered = Store(root: root, account: AccountSession(service: service, vault: vault))
        #expect(!recovered.canCreate)
        #expect(recovered.library.first?.id == id)
    }
}

struct NativeAccountClientTests {
    @Test func verifiedTokenRequiresCorrectHostSecureCookieAndExactShape() throws {
        let now = Date()
        let cookie = "tma_s=\(fakeToken); Path=/; Max-Age=2592000; Secure; HttpOnly; SameSite=Lax"
        func response(host: String, cookie: String) -> HTTPURLResponse {
            HTTPURLResponse(url: URL(string: "https://\(host)/api/auth/verify")!, statusCode: 200,
                            httpVersion: "HTTP/1.1", headerFields: ["Set-Cookie": cookie])!
        }
        let credential = try #require(NativeAccountClient.credential(user: fakeUser, response: response(host: "tellagain.app", cookie: cookie), now: now))
        #expect(credential.token == fakeToken)
        #expect(credential.expires > now)
        #expect(NativeAccountClient.credential(user: fakeUser, response: response(host: "wrong.example", cookie: cookie), now: now) == nil)
        #expect(NativeAccountClient.credential(user: fakeUser, response: response(host: "tellagain.app", cookie: "tma_s=invalid; Path=/; Secure; HttpOnly"), now: now) == nil)
    }

    @Test func unifiedAccountStartUsesExistingEndpointAndNoIdentityInWritingRequests() async throws {
        let stub = Stub { _ in (200, json(["ok": true])) }
        let client = NativeAccountClient(session: stub.client.session)
        try await client.sendCode(email: fakeEmail)
        let request = try #require(stub.sent.first)
        #expect(request.request.url?.absoluteString == "https://tellagain.app/api/auth/start")
        #expect(request.request.value(forHTTPHeaderField: "Cookie") == nil)
        let body = try #require(JSONSerialization.jsonObject(with: request.body) as? [String: String])
        #expect(body == ["email": fakeEmail, "mode": "continue"])
        let audio = APIClient().transcribeRequest(audio: URL(fileURLWithPath: "/fictional.m4a"), names: "Fictional name")
        #expect(audio.value(forHTTPHeaderField: "Cookie") == nil)
        #expect(audio.value(forHTTPHeaderField: "Authorization") == nil)
    }

    @Test func existingSessionUsesCookieOnlyForAccountStatus() async throws {
        let stub = Stub { _ in (200, json(["user": ["email": fakeEmail, "created": 1, "owner": false]])) }
        let client = NativeAccountClient(session: stub.client.session)
        let user = try await client.currentUser(token: fakeToken)
        #expect(user == fakeUser)
        let request = try #require(stub.sent.first)
        #expect(request.request.url?.path == "/api/me")
        #expect(request.request.value(forHTTPHeaderField: "Cookie") == "tma_s=" + fakeToken)
        #expect(request.request.url?.query == nil)
    }
}
