import Foundation

/// Book pages contain only saved stories. Chunks keep their exact source text, including punctuation and paragraph breaks.
struct BookPage: Identifiable, Equatable {
    var id: String
    var interviewID: UUID
    var title: String
    var who: String
    var text: String
    var photoFile: String?
    var number: Int

    static func make(from interviews: [Interview]) -> [BookPage] {
        var pages: [BookPage] = []
        for iv in interviews.sorted(by: { $0.startedAt < $1.startedAt }) {
            guard let s = iv.story, !s.text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || iv.photoFile != nil else { continue }
            var remainder = s.text[...], part = 0
            if remainder.isEmpty {
                pages.append(BookPage(id: "\(iv.id)-0", interviewID: iv.id, title: s.title, who: iv.storyteller.name, text: "", photoFile: iv.photoFile, number: pages.count + 1))
            }
            while !remainder.isEmpty {
                // Keep pages comfortably below the physical PDF's capacity, including long words and large Unicode glyphs.
                let limit = part == 0 && iv.photoFile != nil ? 450 : 850
                var end = remainder.index(remainder.startIndex, offsetBy: limit, limitedBy: remainder.endIndex) ?? remainder.endIndex
                if end < remainder.endIndex, let space = remainder[..<end].lastIndex(where: \.isWhitespace), space > remainder.startIndex { end = remainder.index(after: space) }
                pages.append(BookPage(id: "\(iv.id)-\(part)", interviewID: iv.id, title: s.title, who: iv.storyteller.name,
                                      text: String(remainder[..<end]), photoFile: part == 0 ? iv.photoFile : nil, number: pages.count + 1))
                remainder = remainder[end...]; part += 1
            }
        }
        return pages
    }
}

extension Store {
    var library: [Interview] { interviews.filter { !$0.savedAnswers.isEmpty || $0.story != nil } }
    var bookPages: [BookPage] { BookPage.make(from: interviews) }
    var needsBackup: Bool {
        library.contains { iv in
            if let revision = iv.revision { return backedUpRevisions[iv.id.uuidString] != revision.uuidString }
            return (iv.updatedAt ?? iv.startedAt) > (lastBackup ?? .distantPast)
        }
    }

    func answeredQuestionIDs(for person: Person) -> Set<String> {
        Set(interviews.filter { $0.storyteller.id == person.id }.flatMap { $0.savedAnswers.compactMap(\.questionID) })
    }

    func nextQuestion(for person: Person, bank: QuestionBank = .shared) -> Question? {
        let asked = answeredQuestionIDs(for: person)
        let pool = bank.suggested(for: person.rel).filter { !asked.contains($0.id) }
        let target = QuestionPlan.depth(afterAnswers: asked.count)
        return pool.sorted { a, b in
            let da = abs(a.d - target), db = abs(b.d - target)
            return da == db ? a.id < b.id : da < db
        }.first
    }

    func updatePerson(_ person: Person) {
        upsertPerson(person)
        for var iv in interviews where iv.storyteller.id == person.id {
            iv.storyteller = person
            save(iv)
        }
    }

    @discardableResult
    func saveOwnStory(title: String, text: String, photo: Data?) throws -> UUID {
        guard canCreate else { throw AccountError.invalidSession }
        let body = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !body.isEmpty || photo != nil else { throw LibraryError.emptyStory }
        let name = family.myName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else { throw LibraryError.nameRequired }
        let me = family.people.first(where: \.isSelf) ?? Person(name: name, rel: "self")
        upsertPerson(me)
        var iv = Interview(storyteller: me, asker: "")
        iv.story = Story(title: title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty ? "Untitled story" : title, text: body, quote: "", edited: true)
        try LibraryDisk.createDirectory(dir(iv.id))
        if let photo { try LibraryDisk.write(photo, to: dir(iv.id).appendingPathComponent("photo.jpg")); iv.photoFile = "photo.jpg" }
        guard save(iv) else { throw LibraryError.storage }
        return iv.id
    }
}

enum LibraryError: LocalizedError {
    case emptyStory, nameRequired, invalidBackup, storage
    var errorDescription: String? {
        switch self {
        case .emptyStory: return "Add some words or a photo to save this story."
        case .nameRequired: return "Add your first name to save your story."
        case .invalidBackup: return "This backup couldn't be opened. Choose a Tell Me Again iPhone backup."
        case .storage: return "This story couldn't be saved. Free some space and try again."
        }
    }
}
