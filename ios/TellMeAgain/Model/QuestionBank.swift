import Foundation

/// One question from the shared bank (questions.js, exported to questions.json by ios/tools/export-questions.mjs).
struct Question: Codable, Hashable, Identifiable {
    var id: String
    var c: String
    var d: Int
    var q: String
    var f: [String]
    var tip: String
    var sensitive: Bool?
    var `for`: [String]?
}

struct Relation: Codable, Hashable, Identifiable {
    var id: String
    var label: String
}

struct QuestionBank: Codable {
    struct Chapter: Codable, Hashable { var id: String; var label: String }
    var chapters: [Chapter]
    var relations: [Relation]
    var questions: [Question]

    static let shared: QuestionBank = load(from: Bundle.main.url(forResource: "questions", withExtension: "json"))

    static func load(from url: URL?) -> QuestionBank {
        guard let url, let data = try? Data(contentsOf: url),
              let bank = try? JSONDecoder().decode(QuestionBank.self, from: data) else {
            return QuestionBank(chapters: [], relations: [], questions: [])
        }
        return bank
    }

    /// What the app suggests on its own, as `suggestFor` in questions.js: questions for anyone, plus those written for this relationship.
    /// With no known relationship, only questions for anyone, so a grandmother is never asked about sharing a room "with me".
    func suggested(for rel: String?) -> [Question] {
        questions.filter { q in
            guard let only = q.for else { return true }
            guard let rel, rel != "other" else { return false }
            return only.contains(rel)
        }
    }

    func chapterLabel(_ id: String) -> String { chapters.first { $0.id == id }?.label ?? "" }
    func relationLabel(_ id: String) -> String { relations.first { $0.id == id }?.label ?? id }
}

/// Chooses the next question: warm-up questions first, going deeper as the interview goes on, never the same question twice.
struct QuestionPlan {
    let pool: [Question]
    var asked: Set<String> = []
    var skipped: Set<String> = []

    init(bank: QuestionBank, rel: String?) {
        pool = bank.suggested(for: rel)
    }

    /// Depth to aim for after `answered` answers: two at each level, from 1 (warm-up) to 4 (values and legacy).
    static func depth(afterAnswers answered: Int) -> Int { min(4, 1 + answered / 2) }

    mutating func next<G: RandomNumberGenerator>(answered: Int, using rng: inout G) -> Question? {
        let fresh = pool.filter { !asked.contains($0.id) && !skipped.contains($0.id) }
        let candidates = fresh.isEmpty ? pool.filter { !asked.contains($0.id) } : fresh
        if fresh.isEmpty { skipped = [] }
        guard !candidates.isEmpty else { return nil }
        let target = Self.depth(afterAnswers: answered)
        let best = candidates.map { abs($0.d - target) }.min() ?? 0
        let q = candidates.filter { abs($0.d - target) == best }.randomElement(using: &rng)
        return q
    }

    mutating func next(answered: Int) -> Question? {
        var g = SystemRandomNumberGenerator()
        return next(answered: answered, using: &g)
    }

    mutating func markAsked(_ q: Question) { asked.insert(q.id) }
    mutating func markSkipped(_ q: Question) { skipped.insert(q.id) }
}
