import AVFoundation
import Foundation
import Testing
@testable import TellMeAgain

struct NamesTests {
    @Test func listIsHintsThenPeopleThenStorytellerThenMe_trimmedWhole() {
        let f = Family(myName: "Temi", people: [Person(name: "Mum", rel: "parent"), Person(name: "Uncle Bayo", rel: "relative")], hints: " Ọbalende ,ngozi, Ngozi")
        #expect(Names.list(family: f, storyteller: f.people[0]) == "Ọbalende, ngozi, Mum, Uncle Bayo, Temi")
        #expect(Names.list(family: f, storyteller: nil, limit: 20) == "Ọbalende, ngozi, Mum") // never cut mid-name
    }

    @Test func fixesReplaceWholeWordsOnly() {
        let t = "We lived in a nicha. Anicha? No: a  nicha, near Nair's house. Nairobi is far."
        let out = Names.apply([NameFix(heard: "a nicha", to: "Onitsha"), NameFix(heard: "Nair", to: "Nnaa")], to: t)
        #expect(out == "We lived in Onitsha. Anicha? No: Onitsha, near Nnaa's house. Nairobi is far.")
    }

    @Test func fixesKeepSpecialCharactersLiteral() {
        #expect(Names.apply([NameFix(heard: "jo", to: "$1 Jọ")], to: "jo said") == "$1 Jọ said")
    }

    @Test func contextShowsWordsAround() throws {
        let c = try #require(Names.context(of: "Enugu", in: "My mother told me I was born in the rainy season in enugu, at home with the midwife singing", around: 20))
        #expect(c.word == "enugu")
        #expect(c.before == "…rainy season in ")
        #expect(c.after == ", at home with the…")
        let whole = try #require(Names.context(of: "Ngozi", in: "And Ngozi took the wall.", around: 40))
        #expect(whole.before == "And " && whole.after == " took the wall.") // no ellipsis where nothing was cut
    }

    @Test func fixesJoinTheHintsAtTheFront() {
        #expect(Names.addingFixes([NameFix(heard: "a nicha", to: "Onitsha"), NameFix(heard: "x", to: "ngozi")], to: "Ngozi, Enugu") == "Onitsha, Ngozi, Enugu")
    }
}

struct QuestionTests {
    let bank = QuestionBank.load(from: URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().appendingPathComponent("TellMeAgain/Resources/questions.json"))

    @Test func bankLoadsFromTheWebExport() {
        #expect(bank.questions.count > 80)
        #expect(bank.relations.contains { $0.id == "self" })
        #expect(Set(bank.questions.map(\.id)).count == bank.questions.count)
    }

    @Test func grandparentsAreNeverAskedSiblingQuestions() {
        let forGran = bank.suggested(for: "grandparent")
        #expect(!forGran.contains { $0.id == "us-room" })
        #expect(bank.suggested(for: "sibling").contains { $0.id == "us-room" })
        #expect(bank.suggested(for: "other").allSatisfy { $0.for == nil })
        #expect(bank.suggested(for: nil).allSatisfy { $0.for == nil })
    }

    @Test func planStartsWarmGoesDeeperAndNeverRepeats() {
        var plan = QuestionPlan(bank: bank, rel: "parent")
        var rng = SeededRNG(seed: 7)
        var seen = Set<String>()
        for n in 0..<8 {
            let q = try! #require(plan.next(answered: n, using: &rng))
            #expect(q.d == QuestionPlan.depth(afterAnswers: n))
            #expect(seen.insert(q.id).inserted)
            plan.markAsked(q)
        }
    }

    @Test func anotherQuestionSkipsTheCurrentOne() {
        var plan = QuestionPlan(bank: bank, rel: "parent")
        var rng = SeededRNG(seed: 1)
        let first = plan.next(answered: 0, using: &rng)!
        plan.markSkipped(first)
        for _ in 0..<20 { #expect(plan.next(answered: 0, using: &rng)?.id != first.id) }
    }
}

struct ConsentTests {
    @Test func grantAndWithdrawBothParts() {
        var c = Consent()
        #expect(!c.canWriteUp)
        c.grant(now: Date(timeIntervalSince1970: 10))
        #expect(c.canWriteUp && c.noticeVersion == Consent.version && c.givenAt == Date(timeIntervalSince1970: 10))
        c.withdraw(now: Date(timeIntervalSince1970: 20))
        #expect(!c.transcribe && !c.write && c.withdrawnAt == Date(timeIntervalSince1970: 20))
    }
}

@MainActor
@Suite(.serialized)
struct StoreTests {
    func tempStore() -> Store { Store(root: FileManager.default.temporaryDirectory.appendingPathComponent("tma-" + UUID().uuidString)) }

    @Test func tellingYourOwnStoriesKeepsOnePersonForYou() throws {
        let s = tempStore()
        let a = try #require(s.startOwnInterview(myName: " Temi "))
        let b = try #require(s.startOwnInterview(myName: "Temi"))
        #expect(s.family.myName == "Temi")
        #expect(s.family.people.filter(\.isSelf).count == 1)
        #expect(s.interview(a)?.asker == "" && s.interview(b)?.storyteller.name == "Temi")
        #expect(s.interview(a)?.allowed != true)
    }

    @Test func askingSomeoneKeepsThemAndYourName() throws {
        let s = tempStore()
        let mum = Person(name: "Mum", rel: "parent", avatar: "mum")
        let id = try #require(s.startInterview(teller: mum, myName: "Temi"))
        #expect(s.interview(id)?.asker == "Temi")
        #expect(s.family.people == [mum])
        #expect(s.startInterview(teller: mum, myName: "  ") == nil)
    }

    @Test func interviewsAndFamilySurviveARestart() throws {
        let s = tempStore()
        s.family.myName = "Temi"
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Temi")
        iv.answers = [Answer(question: "Where?", duration: 3, state: .saved, text: "Enugu")]
        s.save(iv)
        let again = Store(root: s.root)
        #expect(again.family.myName == "Temi")
        let back = try #require(again.interviews.first)
        #expect(again.interviews.count == 1)
        #expect(back.id == iv.id && back.storyteller == iv.storyteller && back.answers.map(\.text) == ["Enugu"])
        #expect(abs(back.startedAt.timeIntervalSince(iv.startedAt)) < 1) // kept to the second
    }

    @Test func qaSkipsUnsavedAndSilentAnswers() {
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Temi")
        iv.answers = [Answer(question: "A", state: .saved, text: "one"), Answer(question: "B", state: .saved, text: "  "),
                      Answer(question: "C", state: .recording, text: "x"), Answer(question: "D", state: .saved, text: nil)]
        #expect(iv.qa == [QA(q: "A", a: "one")])
    }

    @Test func writeUpTranscribesChecksNamesThenWrites() async throws {
        let s = tempStore()
        s.consent.grant()
        let stub = Stub { _ in (500, Data()) }; s.api = stub.client
        s.family.myName = "Temi"
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Temi")
        let a1 = Answer(question: "Where were you born?", state: .saved), a2 = Answer(question: "Who sang?", state: .saved, text: "My father sang.")
        iv.answers = [a1, a2]
        s.save(iv)
        try Data([0]).write(to: s.audioURL(a1, in: iv.id))
        stub.reply { r in
            if r.url!.path == "/api/transcribe" { return (200, json(["text": "I was born in a nicha."])) }
            return (200, json(["names": [["heard": "a nicha", "kind": "place", "guess": "Onitsha"]]]))
        }
        var steps: [String] = []
        var checked: [NameCheck] = []
        let writing = Task { @MainActor in
            try await s.writeUp(iv.id, step: { steps.append($0) }, check: { items in
                checked = items
                stub.reply { _ in (200, json(["title": "Born in Onitsha", "story": "I was born in Onitsha. My father sang.", "quote": "My father sang."])) }
                return [NameFix(heard: "a nicha", to: "Onitsha")]
            })
        }
        try await writing.value
        let out = try #require(s.interview(iv.id))
        #expect(steps == ["Listening to the answer", "Looking for names", "Writing Mum's story"])
        #expect(checked.map(\.heard) == ["a nicha"])
        #expect(out.answers[0].text == "I was born in Onitsha.")
        #expect(out.answers[0].textSource == .edited)
        #expect(out.story?.title == "Born in Onitsha")
        #expect(out.story?.quote == "My father sang.")
        #expect(s.family.hints == "Onitsha")
        let body = try JSONSerialization.jsonObject(with: try #require(stub.sent.last).body) as! [String: Any]
        let qa = body["qa"] as! [[String: String]]
        #expect(qa.first?["a"] == "I was born in Onitsha.") // the fixed spelling reaches the writer
    }

    @Test func writeUpWithNoSpeechSaysSo() async throws {
        let s = tempStore()
        s.consent.grant()
        let stub = Stub { _ in (500, Data()) }; s.api = stub.client
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Temi")
        let a = Answer(question: "Q", state: .saved)
        iv.answers = [a]
        s.save(iv)
        try Data([0]).write(to: s.audioURL(a, in: iv.id))
        stub.reply { _ in (200, json(["text": ""])) }
        await #expect(throws: WriteUpError.self) { try await s.writeUp(iv.id, step: { _ in }, check: { _ in [] }) }
        #expect(s.interview(iv.id)?.answers[0].text == "") // heard as silence, not asked again
    }

    @Test func interviewsWithNothingRecordedAreCleanedUp() {
        let s = tempStore()
        let iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Temi")
        s.save(iv)
        s.recoverUnfinishedTakes()
        #expect(s.interview(iv.id) == nil)
        #expect(!FileManager.default.fileExists(atPath: s.dir(iv.id).path))
    }

    @Test func aTakeCutOffMidRecordingIsRecovered() throws {
        let s = tempStore()
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Temi")
        let a = Answer(question: "Q") // state .recording, as when the app was stopped
        iv.answers = [a, Answer(question: "lost")]
        s.save(iv)
        try writeCAF(seconds: 2, to: s.rawURL(a, in: iv.id))
        try breakHeader(s.rawURL(a, in: iv.id))
        #expect(Store(root: s.root).recoverUnfinishedTakes() == 1)
        let out = try #require(Store(root: s.root).interview(iv.id))
        #expect(out.answers.count == 1) // the answer with no audio on disk is dropped
        #expect(out.answers[0].state == .saved)
        #expect(abs(out.answers[0].duration - 2) < 0.1)
        #expect(FileManager.default.fileExists(atPath: s.audioURL(a, in: iv.id).path))
        #expect(!FileManager.default.fileExists(atPath: s.rawURL(a, in: iv.id).path))
    }
}

struct CAFRepairTests {
    @Test func repairsADataChunkLeftEmpty() throws {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".caf")
        try writeCAF(seconds: 1.5, to: u)
        try breakHeader(u)
        #expect(try CAFRepair.repair(u))
        #expect(abs(AudioFiles.duration(of: u) - 1.5) < 0.01)
        #expect(try !CAFRepair.repair(u)) // already right
    }

    @Test func compressesToAAC() throws {
        let src = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".caf")
        let dst = src.deletingPathExtension().appendingPathExtension("m4a")
        try writeCAF(seconds: 1, to: src)
        #expect(abs(try AudioFiles.compress(src, to: dst) - 1) < 0.01)
        #expect(abs(AudioFiles.duration(of: dst) - 1) < 0.1)
    }

    @Test func refusesFilesThatArentCAF() throws {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".caf")
        try Data("not audio at all".utf8).write(to: u)
        #expect(throws: CAFRepair.Failure.self) { try CAFRepair.repair(u) }
    }
}

/// A tone in the format the recorder uses.
func writeCAF(seconds: Double, to url: URL) throws {
    let f = try AVAudioFile(forWriting: url, settings: AudioFiles.recordSettings, commonFormat: .pcmFormatInt16, interleaved: true)
    let n = AVAudioFrameCount(24_000 * seconds)
    let buf = AVAudioPCMBuffer(pcmFormat: f.processingFormat, frameCapacity: n)!
    buf.frameLength = n
    for i in 0..<Int(n) { buf.int16ChannelData![0][i] = Int16(8000 * sin(Double(i) * 2 * .pi * 440 / 24_000)) }
    try f.write(from: buf)
}

/// What the header can look like when the app is stopped before the recorder closes the file: a data chunk that says it is empty.
func breakHeader(_ url: URL) throws {
    var d = try Data(contentsOf: url)
    let r = try #require(d.range(of: Data("data".utf8)))
    d.replaceSubrange(r.upperBound..<r.upperBound + 8, with: Data(repeating: 0, count: 8))
    try d.write(to: url)
    #expect(AudioFiles.duration(of: url) == 0)
}

struct SeededRNG: RandomNumberGenerator {
    var state: UInt64
    init(seed: UInt64) { state = seed }
    mutating func next() -> UInt64 { state = state &* 6364136223846793005 &+ 1442695040888963407; return state }
}
