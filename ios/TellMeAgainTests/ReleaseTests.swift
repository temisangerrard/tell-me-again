import Foundation
import Testing
@testable import TellMeAgain

struct ProtectedBackupTests {
    @Test func passwordProtectedArchiveRoundTripsAndWrongPassphraseFails() throws {
        let data = Data("A private, fictional story.".utf8)
        let sealed = try ProtectedBackup.seal(data, passphrase: "family story passphrase")
        #expect(ProtectedBackup.isProtected(sealed))
        #expect(!String(decoding: sealed, as: UTF8.self).contains("fictional story"))
        #expect(try ProtectedBackup.open(sealed, passphrase: "family story passphrase") == data)
        #expect(throws: ProtectedBackup.Failure.self) { try ProtectedBackup.open(sealed, passphrase: "wrong passphrase") }
        #expect(throws: ProtectedBackup.Failure.self) { try ProtectedBackup.seal(data, passphrase: "short") }
    }

    @Test func sealAuthenticationRejectsTamperedCiphertext() throws {
        let sealed = try ProtectedBackup.seal(Data("fictional memory".utf8), passphrase: "family story passphrase")
        var value = try #require(JSONSerialization.jsonObject(with: sealed) as? [String: Any])
        let encoded = try #require(value["data"] as? String)
        var cipher = try #require(Data(base64Encoded: encoded))
        cipher[0] ^= 1
        value["data"] = cipher.base64EncodedString()
        let tampered = try JSONSerialization.data(withJSONObject: value)
        #expect(throws: ProtectedBackup.Failure.self) { try ProtectedBackup.open(tampered, passphrase: "family story passphrase") }
    }
}

@MainActor struct ReleaseStorageTests {
    @Test func failedInterviewSaveDoesNotPublishInMemory() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let store = Store(root: root)
        let iv = Interview(storyteller: Person(name: "Fictional Mum", rel: "parent"), asker: "Tester")
        // Put a file where the interview directory should be, to provoke a deterministic write error.
        try Data([1]).write(to: store.dir(iv.id))
        #expect(!store.save(iv))
        #expect(store.interview(iv.id) == nil)
        #expect(store.storageError != nil)
    }

    @Test func failedRecordingRecoveryKeepsSource() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let store = Store(root: root)
        var iv = Interview(storyteller: Person(name: "Fictional Mum", rel: "parent"), asker: "Tester")
        let answer = Answer(question: "A memory")
        iv.answers = [answer]
        #expect(store.save(iv))
        let raw = store.rawURL(answer, in: iv.id)
        let original = Data([1,2,3,4]) // intentionally corrupt fixture
        try original.write(to: raw)
        #expect(store.recoverUnfinishedTakes() == 0)
        #expect(store.interview(iv.id)?.answers.first?.state == .recording)
        #expect(try Data(contentsOf: raw) == original)
        #expect(store.storageError != nil)
    }

    @Test func restoredConsentIsWithdrawnOnDisk() throws {
        let base = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: base) }
        let source = Store(root: base.appendingPathComponent("source"))
        source.family.myName = "Fictional tester"
        source.consent.grant()
        let backup = try source.makeBackup()
        let encrypted = try ProtectedBackup.seal(JSONEncoder.iso.encode(backup), passphrase: "fictional family password")
        let restored = try JSONDecoder.iso.decode(LibraryBackup.self, from: ProtectedBackup.open(encrypted, passphrase: "fictional family password"))
        let destination = Store(root: base.appendingPathComponent("destination"))
        try destination.restoreBackup(restored)
        let disk = try JSONDecoder.iso.decode(FamilyDisk.self, from: Data(contentsOf: destination.root.appendingPathComponent("family.json")))
        #expect(!disk.consent.canWriteUp)
        #expect(!destination.consent.canWriteUp)
        #expect(destination.family.myName == "Fictional tester")
    }
}

#if os(iOS)
@MainActor struct FreeSessionTests {
    @Test func freeTakesDoNotAdvanceGuidedQuestionDepth() throws {
        let root = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: root) }
        let store = Store(root: root)
        let person = Person(name: "Fictional storyteller", rel: "parent")
        var iv = Interview(storyteller: person, asker: "Tester")
        iv.answers = (0..<6).map { _ in Answer(question: "Free recording", state: .saved, text: "A memory.") }
        #expect(store.save(iv))
        #expect(store.answeredQuestionIDs(for: person).isEmpty)
        let session = InterviewSession(store: store, id: iv.id, free: true)
        session.freeMode = false
        #expect(session.question?.d == 1)
        session.anotherQuestion()
        #expect(session.question?.d == 1)
        session.nextQuestion()
        #expect(session.question?.d == 1)
    }
}
#endif
