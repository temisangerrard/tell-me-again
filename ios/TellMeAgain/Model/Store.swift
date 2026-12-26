import Combine
import Foundation

struct FamilyDisk: Codable { var family: Family; var consent: Consent }

/// Everything the app keeps, as files on this phone: one folder per interview (interview.json and its recordings) and family.json.
@MainActor
final class Store: ObservableObject {
    @Published private(set) var interviews: [Interview] = []
    @Published var family = Family() { didSet { saveFamily() } }
    @Published var consent = Consent() {
        didSet {
            saveFamily()
            if !consent.canWriteUp { cancelAllWriting() } // withdrawn: stop what is already on its way
        }
    }

    @Published var writing: [UUID: WritingState] = [:]
    var writingTasks: [UUID: Task<Void, Never>] = [:]
    var nameContinuations: [UUID: CheckedContinuation<[NameFix], Never>] = [:]
    @Published var lastBackup: Date?
    @Published var backedUpRevisions: [String: String] = [:]

    @Published var storageError: String?
    private(set) var storageAvailable = true
    let root: URL
    var api = APIClient()
    private var loading = false
    let account: AccountSession?
    private var accountObserver: AnyCancellable?
    private var accountCredentialObserver: AnyCancellable?
    var canCreate: Bool { account?.canCreate ?? true }

    init(root: URL? = nil, account: AccountSession? = nil) {
        self.account = account
        let base = root ?? FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("TellMeAgain", isDirectory: true)
        self.root = base
        do {
            try LibraryDisk.createDirectory(base, excludeFromBackup: true)
            try LibraryDisk.createDirectory(interviewsDir)
            load()
            if storageAvailable && !FileManager.default.fileExists(atPath: base.appendingPathComponent("family.json").path) {
                saveFamily()
            }
        } catch {
            storageAvailable = false
            storageError = "Couldn't open the family library. Your existing files were kept. Reopen the app to retry."
        }
        if let data = try? Data(contentsOf: base.appendingPathComponent("backup-date.json")) {
            if let status = try? JSONDecoder.iso.decode(BackupStatus.self, from: data) {
                lastBackup = status.date; backedUpRevisions = status.revisions
            } else { lastBackup = try? JSONDecoder.iso.decode(Date.self, from: data) }
        }
        if let account {
            accountObserver = account.objectWillChange.sink { [weak self] _ in self?.objectWillChange.send() }
            accountCredentialObserver = account.$credential.dropFirst().sink { [weak self] credential in
                if credential?.valid() != true { self?.cancelAllWriting() }
            }
        }
    }

    var interviewsDir: URL { root.appendingPathComponent("interviews", isDirectory: true) }
    func dir(_ id: Interview.ID) -> URL { interviewsDir.appendingPathComponent(id.uuidString, isDirectory: true) }
    func audioURL(_ a: Answer, in id: Interview.ID) -> URL { dir(id).appendingPathComponent(a.audioFile) }
    func rawURL(_ a: Answer, in id: Interview.ID) -> URL { dir(id).appendingPathComponent(a.rawFile) }
    func interview(_ id: Interview.ID) -> Interview? { interviews.first { $0.id == id } }

    // MARK: Files

    func load() {
        storageAvailable = true
        loading = true; defer { loading = false }
        let familyURL = root.appendingPathComponent("family.json")
        if FileManager.default.fileExists(atPath: familyURL.path) {
            do {
                let f = try JSONDecoder.iso.decode(FamilyDisk.self, from: Data(contentsOf: familyURL))
                family = f.family; consent = f.consent
            } catch {
                storageAvailable = false
                storageError = "Couldn't read the family details. The original files were kept."
            }
        } else {
            family = Family(); consent = Consent()
        }
        let dirs = (try? FileManager.default.contentsOfDirectory(at: interviewsDir, includingPropertiesForKeys: nil)) ?? []
        interviews = dirs.compactMap { u in
            (try? Data(contentsOf: u.appendingPathComponent("interview.json"))).flatMap { try? JSONDecoder.iso.decode(Interview.self, from: $0) }
        }.sorted { $0.startedAt > $1.startedAt }
    }

    private func saveFamily() {
        guard !loading, storageAvailable else { return }
        do {
            try LibraryDisk.write(JSONEncoder.iso.encode(FamilyDisk(family: family, consent: consent)), to: root.appendingPathComponent("family.json"))
        } catch { storageError = "Family details couldn't be saved. Free some space and try again." }
    }

    /// Writes the interview to disk at once: an answer is on record from the moment its recording starts.
    @discardableResult
    func save(_ original: Interview) -> Bool {
        guard storageAvailable else { return false }
        var iv = original
        iv.updatedAt = Date()
        iv.revision = UUID()
        do {
            try LibraryDisk.createDirectory(dir(iv.id))
            try LibraryDisk.write(JSONEncoder.iso.encode(iv), to: dir(iv.id).appendingPathComponent("interview.json"))
            if let i = interviews.firstIndex(where: { $0.id == iv.id }) { interviews[i] = iv } else { interviews.insert(iv, at: 0) }
            return true
        } catch {
            storageError = "This story couldn't be saved. Existing recordings were kept. Free some space and try again."
            return false
        }
    }

    func delete(_ id: Interview.ID) {
        cancelWriting(id)
        do {
            if FileManager.default.fileExists(atPath: dir(id).path) { try FileManager.default.removeItem(at: dir(id)) }
            interviews.removeAll { $0.id == id }
        } catch { storageError = "The story couldn't be deleted. Try again." }
    }

    func deleteEverything() {
        cancelAllWriting()
        do {
            if FileManager.default.fileExists(atPath: root.path) { try FileManager.default.removeItem(at: root) }
            try LibraryDisk.createDirectory(root, excludeFromBackup: true)
            try LibraryDisk.createDirectory(interviewsDir)
            storageAvailable = true
        } catch { storageError = "Couldn't delete or reopen the library. Reopen the app to check and retry."; return }
        interviews = []
        family = Family()
        consent = Consent()
        lastBackup = nil
        backedUpRevisions = [:]
    }

    // MARK: Recovery

    /// Takes that were still recording when the app stopped: repair the raw file, compress it and keep the answer.
    /// An answer with no audio on disk is dropped. Returns how many takes were saved.
    @discardableResult
    func recoverUnfinishedTakes() -> Int {
        guard storageAvailable else { return 0 }
        var saved = 0
        for var iv in interviews where iv.answers.contains(where: { $0.state == .recording }) {
            var removable = [URL]()
            var recovered = 0
            iv.answers = iv.answers.compactMap { a in
                guard a.state == .recording else { return a }
                let raw = rawURL(a, in: iv.id), out = audioURL(a, in: iv.id)
                var b = a
                if FileManager.default.fileExists(atPath: raw.path) {
                    // Prefer the original. A compressed file left by an interruption might be only a partial take.
                    if (try? CAFRepair.repair(raw)) != nil, let secs = try? AudioFiles.compress(raw, to: out), secs > 0.3 {
                        b.duration = secs; b.state = .saved; recovered += 1; removable.append(raw)
                    } else {
                        storageError = "An unfinished recording is still on this phone. Save a backup before troubleshooting."
                    }
                } else if AudioFiles.duration(of: out) > 0.3 {
                    b.duration = AudioFiles.duration(of: out); b.state = .saved; recovered += 1
                } else if !FileManager.default.fileExists(atPath: out.path) {
                    return nil // no audio was ever written
                } else {
                    storageError = "An unfinished recording is still on this phone. Save a backup before troubleshooting."
                }
                return b
            }
            if save(iv) {
                for url in removable { try? FileManager.default.removeItem(at: url) }
                saved += recovered
            }
        }
        for iv in interviews where iv.answers.isEmpty && iv.story == nil { delete(iv.id) }
        return saved
    }

    // MARK: People

    func upsertPerson(_ p: Person) {
        if let i = family.people.firstIndex(where: { $0.id == p.id }) { family.people[i] = p } else { family.people.append(p) }
    }

    /// Starts an interview where you tell your own stories. Nil without a name.
    @discardableResult
    func startOwnInterview(myName: String) -> UUID? {
        let name = myName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else { return nil }
        var me = family.people.first(where: \.isSelf) ?? Person(name: name, rel: "self")
        me.name = name
        return startInterview(teller: me, myName: name)
    }

    /// Starts an interview with `teller`, asked by you. Nil without your name.
    @discardableResult
    func startInterview(teller: Person, myName: String) -> UUID? {
        guard canCreate else { return nil }
        let name = myName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !name.isEmpty else { return nil }
        family.myName = name
        upsertPerson(teller)
        let iv = Interview(storyteller: teller, asker: teller.isSelf ? "" : name)
        guard save(iv) else { return nil }
        return iv.id
    }

    // MARK: Write-up

    /// The web app's write-up (js/interview-story.js): write out each answer, let the asker fix the names, then write one story.
    /// `check` shows the names screen and returns the fixes; `step` reports progress in words.
    func writeUp(_ id: Interview.ID, step: (String) -> Void, check: ([NameCheck]) async -> [NameFix]) async throws {
        guard var iv = interview(id) else { return }
        try ensureWritingAllowed(id)
        let names = Names.list(family: family, storyteller: iv.storyteller)
        let todo = iv.savedAnswers.filter { $0.text == nil }
        for (n, a) in todo.enumerated() {
            step(todo.count > 1 ? "Listening to answer \(n + 1) of \(todo.count)" : "Listening to the answer")
            try ensureWritingAllowed(id)
            let text = try await api.transcribe(audio: audioURL(a, in: id), names: names)
            try ensureWritingAllowed(id)
            if let i = iv.answers.firstIndex(where: { $0.id == a.id }) {
                iv.answers[i].text = text; iv.answers[i].textSource = .ai
                guard save(iv) else { throw LibraryError.storage }
            }
        }
        guard iv.hasWords else { throw WriteUpError.nothingHeard }

        step("Looking for names")
        try ensureWritingAllowed(id)
        let found = try await api.findNames(StoryRequest(interview: iv, family: family))
        try ensureWritingAllowed(id)
        let doubtful = Names.reviewCandidates(found, text: iv.qa.map(\.a).joined(separator: " "), known: names)
        if !doubtful.isEmpty {
            let fixes = await check(doubtful)
            if !fixes.isEmpty {
                try ensureWritingAllowed(id)
                iv = applying(fixes, to: iv)
                guard save(iv) else { throw LibraryError.storage }
                family.hints = Names.addingFixes(fixes, to: family.hints)
            }
        }

        step(iv.storyteller.isSelf ? "Writing your story" : "Writing \(iv.storyteller.name)'s story")
        try ensureWritingAllowed(id)
        let reply = try await api.writeStory(StoryRequest(interview: iv, family: family))
        try ensureWritingAllowed(id)
        guard !reply.story.isEmpty else { throw WriteUpError.tooLittle }
        iv.story = Story(title: reply.title.isEmpty ? (iv.savedAnswers.first?.question ?? "") : reply.title, text: reply.story, quote: reply.quote ?? "")
        guard save(iv) else { throw LibraryError.storage }
    }

    func applying(_ fixes: [NameFix], to iv: Interview) -> Interview {
        var out = iv
        for i in out.answers.indices {
            guard let t = out.answers[i].text, !t.isEmpty else { continue }
            let fixed = Names.apply(fixes, to: t)
            if fixed != t { out.answers[i].text = fixed; out.answers[i].textSource = .edited }
        }
        return out
    }
}

enum WriteUpError: LocalizedError {
    case nothingHeard, tooLittle
    var errorDescription: String? {
        switch self {
        case .nothingHeard: return "We couldn't hear any speech in this interview. Record a little more and try again."
        case .tooLittle: return "There wasn't enough said to make a story. Record a little more and try again."
        }
    }
}

extension JSONEncoder {
    static let iso: JSONEncoder = { let e = JSONEncoder(); e.dateEncodingStrategy = .iso8601; e.outputFormatting = [.prettyPrinted, .sortedKeys]; return e }()
}

extension JSONDecoder {
    static let iso: JSONDecoder = { let d = JSONDecoder(); d.dateDecodingStrategy = .iso8601; return d }()
}
