import Foundation
import Testing
@testable import TellMeAgain
#if os(iOS)
import PDFKit
#endif

@MainActor @Suite(.serialized)
struct ScreenReviewTests {
    func store() -> Store { Store(root: FileManager.default.temporaryDirectory.appendingPathComponent("review-" + UUID().uuidString)) }

    @Test func sourceAudioRequiresAVerbatimUniquePassage() {
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Sam")
        let answer = Answer(question: "Where?", state: .saved, text: "We walked home together every Sunday.")
        iv.answers = [answer]
        #expect(iv.sourceAnswer(for: "We walked home together")?.id == answer.id)
        #expect(iv.sourceAnswer(for: "We strolled home on Sunday") == nil)
        iv.answers.append(Answer(question: "Who?", state: .saved, text: answer.text))
        #expect(iv.sourceAnswer(for: "We walked home together") == nil)
    }

    @Test func olderPeopleFilesStillDecode() throws {
        let person = try JSONDecoder().decode(Person.self, from: Data(#"{"id":"BBAAFD67-8F37-4810-AC8F-E520B10382A1","name":"Mum","rel":"parent","avatar":"mum"}"#.utf8))
        #expect(person.birthYear == nil && person.grewUp == nil)
    }

    @Test func contextReachesWriterAndSurvivesRestart() throws {
        let s = store()
        let person = Person(name: "Mum", rel: "parent", birthYear: 1954, grewUp: "Leeds")
        let id = try #require(s.startInterview(teller: person, myName: "Sam"))
        let iv = try #require(s.interview(id))
        let request = StoryRequest(interview: iv, family: s.family)
        #expect(request.roots.contains("1954") && request.roots.contains("Leeds"))
        #expect(Store(root: s.root).family.people.first?.grewUp == "Leeds")
    }

    @Test func bookContainsOnlyRealStoriesAndPreservesEveryCharacter() {
        let s = store()
        s.family.myName = "Sam"
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Sam")
        let text = String(repeating: "I remember the red door.\n\nỌbalende was home. 👩🏽‍👧🏽 ", count: 80)
        iv.story = Story(title: "The red door", text: text, quote: "")
        s.save(iv)
        s.save(Interview(storyteller: Person(name: "Dad", rel: "parent"), asker: "Sam"))
        #expect(s.bookPages.count > 1)
        #expect(s.bookPages.map(\.text).joined() == text)
        #expect(s.bookPages.allSatisfy { $0.interviewID == iv.id && $0.title == "The red door" })
    }

    @Test func ownWordsAndPhotoSurviveRecovery() throws {
        let s = store(); s.family.myName = "Sam"
        let id = try s.saveOwnStory(title: "Sunday", text: "We sat by the window.", photo: Data([1, 2, 3]))
        let again = Store(root: s.root)
        again.recoverUnfinishedTakes()
        #expect(again.interview(id)?.story?.text == "We sat by the window.")
        #expect(again.bookPages.first?.photoFile == "photo.jpg")
        #expect(try Data(contentsOf: again.dir(id).appendingPathComponent("photo.jpg")) == Data([1, 2, 3]))
        let photoOnly = try s.saveOwnStory(title: "Photograph", text: "", photo: Data([3]))
        #expect(s.bookPages.contains { $0.interviewID == photoOnly })
    }

    @Test func backupRestoresAudioAndRemindsAfterNextEdit() throws {
        let s = store(); s.family.myName = "Sam"
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Sam")
        let answer = Answer(question: "Where?", duration: 3, state: .saved, text: "Leeds.")
        iv.answers = [answer]; iv.story = Story(title: "Home", text: "I lived in Leeds.", quote: "")
        s.save(iv)
        try Data([1, 2]).write(to: s.audioURL(answer, in: iv.id))
        #expect(s.needsBackup)
        let snapshot = try s.makeBackup(); s.markBackupSaved(snapshot.madeAt)
        #expect(!s.needsBackup)
        let other = store(); other.family.myName = "Old"; other.consent.grant()
        try other.restoreBackup(snapshot)
        #expect(other.family.myName == "Sam" && !other.consent.canWriteUp)
        #expect(other.interview(iv.id)?.story?.text == "I lived in Leeds.")
        #expect(try Data(contentsOf: other.audioURL(answer, in: iv.id)) == Data([1, 2]))
        iv.story?.text += " My sister was there."; s.save(iv)
        #expect(s.needsBackup)
    }

    @Test func editsDuringExportStillNeedANewerBackupAfterRestart() throws {
        let s = store(); s.family.myName = "Sam"
        let id = try s.saveOwnStory(title: "Home", text: "We lived together.", photo: nil)
        let snapshot = try s.makeBackup()
        var iv = try #require(s.interview(id)); iv.story?.text += " My sister was there."; s.save(iv)
        s.markBackupSaved(snapshot.madeAt, revisions: snapshot.revisions)
        #expect(s.needsBackup && Store(root: s.root).needsBackup)
    }

    @Test func badBackupNeverReplacesLibrary() throws {
        let s = store(); s.family.myName = "Sam"
        let id = try s.saveOwnStory(title: "Home", text: "My words.", photo: nil)
        var backup = try s.makeBackup()
        backup.files.append(.init(path: "../outside.txt", data: Data()))
        #expect(throws: (any Error).self) { try s.restoreBackup(backup) }
        #expect(s.interview(id)?.story?.text == "My words.")
    }

    @Test func nextPromptNeverRepeatsAcrossInterviews() throws {
        let bank = QuestionBank.load(from: URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("TellMeAgain/Resources/questions.json"))
        let s = store(); let person = Person(name: "Mum", rel: "parent")
        let first = try #require(s.nextQuestion(for: person, bank: bank))
        var iv = Interview(storyteller: person, asker: "Sam")
        iv.answers = [Answer(question: first.q, questionID: first.id, state: .saved, text: "An answer")]; s.save(iv)
        #expect(s.nextQuestion(for: person, bank: bank)?.id != first.id)
    }

    @Test func learningANameKeepsTheWholeLocalDictionary() {
        let hints = (0..<40).map { "Family place \($0)" }.joined(separator: ", ")
        let updated = Names.addingFixes([NameFix(heard: "a nicha", to: "Onitsha")], to: hints)
        #expect(updated == "Onitsha, " + hints)
    }

    @Test func knownAndConfidentNamesAreOmitted() {
        let items = [NameCheck(heard: "Ngozi", kind: "person", guess: "Ngozi"),
                     NameCheck(heard: "Leeds", kind: "place", guess: "Leeds", doubt: false),
                     NameCheck(heard: "a nicha", kind: "place", guess: "Onitsha")]
        #expect(Names.reviewCandidates(items, text: "Ngozi lived in Leeds and a nicha.", known: "Ngozi").map(\.heard) == ["a nicha"])
    }

    @Test func writeUpNeedsConsentEvenWhenCalledDirectly() async throws {
        let s = store(); let id = try #require(s.startOwnInterview(myName: "Sam"))
        let stub = Stub { _ in (200, json([:])) }; s.api = stub.client
        await #expect(throws: WritingError.self) { try await s.writeUp(id, step: { _ in }, check: { _ in [] }) }
        #expect(stub.sent.isEmpty)
    }

    @Test func libraryOwnsWritingAndPreventsDuplicateRequests() async throws {
        let s = store(); s.family.myName = "Sam"; s.consent.grant()
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Sam")
        iv.answers = [Answer(question: "Where?", state: .saved, text: "I grew up in Leeds.")]; s.save(iv)
        let stub = Stub { request in
            if String(data: request.httpBody ?? Data(), encoding: .utf8)?.contains("\"task\":\"names\"") == true { return (200, json(["names": []])) }
            return (200, json(["title": "Leeds", "story": "I grew up in Leeds.", "quote": ""]))
        }
        s.api = stub.client
        s.beginWriting(iv.id); let task = try #require(s.writingTasks[iv.id]); s.beginWriting(iv.id)
        #expect(s.writing[iv.id]?.active == true)
        await task.value
        #expect(s.interview(iv.id)?.story?.title == "Leeds" && s.writing[iv.id] == nil)
        #expect(stub.sent.count == 2)
    }

    @Test func deletingWhileTranscriptionIsPendingNeverRestoresData() async throws {
        let s = store(); s.family.myName = "Sam"; s.consent.grant()
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Sam")
        let answer = Answer(question: "Where?", state: .saved)
        iv.answers = [answer]; s.save(iv)
        try Data([0]).write(to: s.audioURL(answer, in: iv.id))
        let gate = DispatchSemaphore(value: 0)
        let stub = Stub { _ in
            _ = gate.wait(timeout: .now() + 5)
            return (200, json(["text": "I lived in Leeds."]))
        }
        s.api = stub.client; s.beginWriting(iv.id)
        let task = try #require(s.writingTasks[iv.id])
        for _ in 0..<200 where stub.sent.isEmpty { try await Task.sleep(for: .milliseconds(10)) }
        #expect(stub.sent.count == 1)
        s.deleteEverything(); gate.signal()
        await task.value
        #expect(s.interviews.isEmpty && s.writing.isEmpty)
        #expect(!FileManager.default.fileExists(atPath: s.dir(iv.id).path))
        #expect(stub.sent.count == 1)
    }

    @Test func withdrawingConsentStopsTheRemainingRequests() async throws {
        let s = store(); s.family.myName = "Sam"; s.consent.grant()
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Sam")
        let answers = [Answer(question: "Where?", state: .saved), Answer(question: "Who?", state: .saved)]
        iv.answers = answers; s.save(iv)
        for answer in answers { try Data([0]).write(to: s.audioURL(answer, in: iv.id)) }
        let gate = DispatchSemaphore(value: 0)
        let stub = Stub { _ in
            _ = gate.wait(timeout: .now() + 5)
            return (200, json(["text": "I lived in Leeds."]))
        }
        s.api = stub.client; s.beginWriting(iv.id)
        let task = try #require(s.writingTasks[iv.id])
        for _ in 0..<200 where stub.sent.isEmpty { try await Task.sleep(for: .milliseconds(10)) }
        #expect(stub.sent.count == 1)
        s.consent.withdraw(); gate.signal()
        await task.value
        #expect(stub.sent.count == 1 && s.interview(iv.id)?.story == nil)
    }

    @Test func deletingOneInterviewWhileItIsWrittenNeverRestoresIt() async throws {
        let s = store(); s.family.myName = "Sam"; s.consent.grant()
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Sam")
        let answer = Answer(question: "Where?", state: .saved)
        iv.answers = [answer]; s.save(iv)
        try Data([0]).write(to: s.audioURL(answer, in: iv.id))
        let gate = DispatchSemaphore(value: 0)
        let stub = Stub { _ in
            _ = gate.wait(timeout: .now() + 5)
            return (200, json(["text": "I lived in Leeds."]))
        }
        s.api = stub.client; s.beginWriting(iv.id)
        let task = try #require(s.writingTasks[iv.id])
        for _ in 0..<200 where stub.sent.isEmpty { try await Task.sleep(for: .milliseconds(10)) }
        s.delete(iv.id)
        #expect(task.isCancelled && s.writing[iv.id] == nil)
        gate.signal(); await task.value
        #expect(s.interview(iv.id) == nil && s.writing[iv.id] == nil)
        #expect(!FileManager.default.fileExists(atPath: s.dir(iv.id).path))
        #expect(stub.sent.count == 1)
    }

    @Test func withdrawingConsentCancelsTheRequestInFlight() async throws {
        let s = store(); s.family.myName = "Sam"; s.consent.grant()
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Sam")
        let answer = Answer(question: "Where?", state: .saved)
        iv.answers = [answer]; s.save(iv)
        try Data([0]).write(to: s.audioURL(answer, in: iv.id))
        let gate = DispatchSemaphore(value: 0)
        let stub = Stub { _ in
            _ = gate.wait(timeout: .now() + 5)
            return (200, json(["text": "I lived in Leeds."]))
        }
        s.api = stub.client; s.beginWriting(iv.id)
        let task = try #require(s.writingTasks[iv.id])
        for _ in 0..<200 where stub.sent.isEmpty { try await Task.sleep(for: .milliseconds(10)) }
        s.consent.withdraw()
        #expect(task.isCancelled && s.writing[iv.id] == nil)
        gate.signal(); await task.value
        #expect(s.writing[iv.id] == nil && s.interview(iv.id)?.answers.first?.text == nil)
    }

    #if os(iOS)
    @Test func exportedPDFUsesRealPagesAndAllWords() throws {
        let s = store(); s.family.myName = "Sam"
        _ = try s.saveOwnStory(title: "The red door", text: String(repeating: "We walked home together. ", count: 120), photo: nil)
        let pages = s.bookPages
        let data = BookPDF.render(title: "Our stories", pages: pages, root: s.root)
        let pdf = try #require(PDFDocument(data: data))
        #expect(pdf.pageCount == pages.count + 1)
        let text = (1..<pdf.pageCount).compactMap { pdf.page(at: $0)?.string }.joined(separator: " ")
        let words = text.split(whereSeparator: \.isWhitespace).map(String.init)
        for word in ["We", "walked", "home", "together."] { #expect(words.filter { $0 == word }.count == 120) }
    }
    #endif
}
