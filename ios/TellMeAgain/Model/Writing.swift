import Foundation

enum WritingState {
    case working(String)
    case checking([NameCheck])
    case failed(String)

    var label: String {
        switch self {
        case .working(let step): return step
        case .checking: return "Check the names"
        case .failed: return "Needs attention"
        }
    }
    var active: Bool { if case .failed = self { return false }; return true }
}

extension Store {
    func ensureWritingAllowed(_ id: UUID) throws {
        try Task.checkCancellation()
        guard interview(id) != nil else { throw CancellationError() }
        guard canCreate else { throw AccountError.invalidSession }
        guard consent.canWriteUp else { throw WritingError.consentRequired }
    }

    /// Owned by the library, so navigation never abandons a draft or a names check.
    func beginWriting(_ id: UUID) {
        guard canCreate, consent.canWriteUp, writingTasks[id] == nil else { return }
        writing[id] = .working("Getting ready")
        writingTasks[id] = Task { [weak self] in
            guard let self else { return }
            defer { self.writingTasks[id] = nil }
            do {
                try await self.writeUp(id, step: { self.writing[id] = .working($0) }, check: { items in
                    await withCheckedContinuation { continuation in
                        self.nameContinuations[id] = continuation
                        self.writing[id] = .checking(items)
                    }
                })
                self.writing[id] = nil
            } catch is CancellationError {
                self.writing[id] = nil
            } catch {
                if Task.isCancelled || self.interview(id) == nil { self.writing[id] = nil }
                else { self.writing[id] = .failed(error.localizedDescription) }
            }
        }
    }

    func finishNames(_ id: UUID, fixes: [NameFix]) {
        writing[id] = .working("Writing the story")
        nameContinuations.removeValue(forKey: id)?.resume(returning: fixes)
    }

    func cancelAllWriting() {
        for id in Set(writing.keys).union(writingTasks.keys) { cancelWriting(id) }
    }

    func cancelWriting(_ id: UUID) {
        writingTasks[id]?.cancel()
        nameContinuations.removeValue(forKey: id)?.resume(returning: [])
        writing[id] = nil
    }
}

enum WritingError: LocalizedError {
    case consentRequired
    var errorDescription: String? { "Turn on writing stories in Family." }
}
