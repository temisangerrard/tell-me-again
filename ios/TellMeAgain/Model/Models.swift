import Foundation

/// Someone who tells stories. `rel` is how they are related to the person asking, one of the question bank's relations ("self" is you).
struct Person: Codable, Hashable, Identifiable {
    var id = UUID()
    var name: String
    var rel: String
    /// Which of the cast stands for them (gran, mum, dad, aunty, kid); nil until chosen.
    var birthYear: Int?
    var grewUp: String?
    var avatar: String? = nil // decoded for older files; no longer shown

    var isSelf: Bool { rel == "self" }
}

/// One spoken answer: the question that was asked, the recording on this phone, and its words once written out.
struct Answer: Codable, Hashable, Identifiable {
    enum State: String, Codable { case recording, saved }
    enum TextSource: String, Codable { case ai, edited }

    var id = UUID()
    var question: String
    var questionID: String?
    var recordedAt = Date()
    var duration: TimeInterval = 0
    var state: State = .recording
    /// nil until it has been written out; "" when there was no speech in it.
    var text: String?
    var textSource: TextSource?

    /// The finished recording, AAC in an .m4a file, next to the interview.
    var audioFile: String { id.uuidString + ".m4a" }
    /// While recording: uncompressed audio that is still readable if the app is stopped mid-answer.
    var rawFile: String { id.uuidString + ".caf" }
}

struct Story: Codable, Hashable {
    var title: String
    var text: String
    var quote: String
    var madeAt = Date()
    var edited = false
}

struct Interview: Codable, Hashable, Identifiable {
    var id = UUID()
    var storyteller: Person
    var asker: String
    var startedAt = Date()
    var answers: [Answer] = []
    var story: Story?
    /// The storyteller agreed to be recorded (asked at the first tap of Record).
    var allowed: Bool?
    var photoFile: String?
    var updatedAt: Date?
    var revision: UUID?

    var savedAnswers: [Answer] { answers.filter { $0.state == .saved } }

    /// The questions and answers that have words, in order, as the story writer takes them.
    var qa: [QA] {
        savedAnswers.compactMap { a in
            let t = (a.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            return t.isEmpty ? nil : QA(q: a.question, a: t)
        }
    }

    var hasWords: Bool { !qa.isEmpty }

    /// Offer source audio only for a verbatim passage with one unambiguous original answer.
    func sourceAnswer(for passage: String) -> Answer? {
        let clean: (String) -> String = { $0.split(whereSeparator: \.isWhitespace).joined(separator: " ").lowercased() }
        let needle = clean(passage)
        guard needle.split(separator: " ").count >= 4 else { return nil }
        let matches = savedAnswers.filter { clean($0.text ?? "").contains(needle) }
        return matches.count == 1 ? matches.first : nil
    }

    /// What to call it in a list: the story's title once written, otherwise the first question.
    var displayTitle: String {
        if let t = story?.title, !t.isEmpty { return t }
        if let q = savedAnswers.first?.question, !q.isEmpty { return q }
        return "\(storyteller.name)'s story"
    }
}

struct QA: Codable, Hashable {
    var q: String
    var a: String
}

/// What the app keeps about the family: who asks, who tells, and the names speech-to-text needs help with.
struct Family: Codable, Hashable {
    var myName = ""
    var people: [Person] = []
    /// Names and places, comma separated, in the family's own spelling. Fixes from "Check the names" are added here.
    var hints = ""
    /// Where the family comes from, in their own words.
    var roots = ""
    var bookTitle: String?
}
