import SwiftUI

/// Runs one interview: a question at a time, each answer recorded to its own file on this phone.
@MainActor
final class InterviewSession: ObservableObject {
    @Published private(set) var question: Question?
    @Published private(set) var answered = false
    @Published private(set) var saving = false
    @Published var error: String?
    @Published var freeMode: Bool
    @Published var customPrompt = ""
    let recorder = Recorder()

    private let store: Store
    let id: UUID
    private var plan: QuestionPlan
    private var current: Answer?

    init(store: Store, id: UUID, free: Bool = false) {
        self.store = store
        self.id = id
        self.freeMode = free
        let iv = store.interview(id)
        plan = QuestionPlan(bank: .shared, rel: iv?.storyteller.rel)
        if let person = iv?.storyteller { plan.asked = store.answeredQuestionIDs(for: person) }
        question = iv.map { store.nextQuestion(for: $0.storyteller) } ?? plan.next(answered: plan.asked.count)
        recorder.onInterrupted = { [weak self] in Task { await self?.stop() } }
    }

    var interview: Interview? { store.interview(id) }
    var answerCount: Int { interview?.savedAnswers.count ?? 0 }
    var questionNumber: Int { answerCount + (answered ? 0 : 1) }

    var allowed: Bool { interview?.allowed == true }

    /// The storyteller agreed on the permission sheet and the phone let the app use the mic.
    func allow() async -> Bool {
        guard await Recorder.requestPermission() else { error = RecorderError.noPermission.errorDescription; return false }
        guard var iv = interview else { return false }; iv.allowed = true
        return store.save(iv)
    }

    func toggle() async {
        if recorder.isRecording { await stop() } else if !recorder.isStarting { await start() }
    }

    private func start() async {
        guard store.canCreate else { error = AccountError.invalidSession.localizedDescription; return }
        guard var iv = interview, iv.allowed == true else { return }
        error = nil
        let prompt = customPrompt.trimmingCharacters(in: .whitespacesAndNewlines)
        let a = freeMode ? Answer(question: prompt.isEmpty ? "Free recording" : prompt, questionID: nil) :
            Answer(question: question?.q ?? "", questionID: question?.id)
        iv.answers.append(a)
        guard store.save(iv) else { error = "The recording could not be prepared. Free some space and try again."; return }
        do {
            try await recorder.start(to: store.rawURL(a, in: id))
            current = a
        } catch {
            iv.answers.removeAll { $0.id == a.id }
            store.save(iv)
            self.error = (error as? LocalizedError)?.errorDescription ?? RecorderError.couldNotStart.errorDescription
        }
    }

    private func stop() async {
        guard let a = current else { return }
        current = nil
        recorder.stop()
        saving = true
        defer { saving = false }
        let raw = store.rawURL(a, in: id), out = store.audioURL(a, in: id)
        let secs: TimeInterval
        do { secs = try await Task.detached { try AudioFiles.compress(raw, to: out) }.value }
        catch { self.error = "The answer was kept on this phone. Reopen the app to recover it."; return }
        guard var iv = interview, let i = iv.answers.firstIndex(where: { $0.id == a.id }) else { return }
        if secs < 0.5 {
            iv.answers.remove(at: i) // a tap, not an answer
        } else {
            iv.answers[i].duration = secs
            iv.answers[i].state = .saved
        }
        guard store.save(iv) else {
            error = "The recording was kept on this phone. Reopen the app to recover it."
            return
        }
        if secs < 0.5 { try? FileManager.default.removeItem(at: out) }
        else {
            answered = true
            if !freeMode, let q = question { plan.markAsked(q) }
        }
        try? FileManager.default.removeItem(at: raw)
    }

    func nextQuestion() {
        answered = false
        if freeMode { customPrompt = ""; return }
        question = plan.next(answered: plan.asked.count)
    }

    func anotherQuestion() {
        if let q = question { plan.markSkipped(q) }
        question = plan.next(answered: plan.asked.count)
    }
}

struct InterviewView: View {
    @StateObject private var session: InterviewSession
    @Binding var path: [Route]

    init(store: Store, id: UUID, path: Binding<[Route]>, free: Bool = false) {
        _session = StateObject(wrappedValue: InterviewSession(store: store, id: id, free: free))
        _path = path
    }

    var body: some View {
        InterviewBody(session: session, recorder: session.recorder, path: $path)
    }
}

private struct InterviewBody: View {
    @ObservedObject var session: InterviewSession
    @ObservedObject var recorder: Recorder
    @Binding var path: [Route]
    @State private var showFollowUps = false
    @State private var askPermission = false

    var body: some View {
        let name = session.interview?.storyteller.name ?? ""
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Picker("Session", selection: $session.freeMode) {
                        Text("Free recording").tag(true)
                        Text("Guided questions").tag(false)
                    }.pickerStyle(.segmented).disabled(recorder.isRecording || recorder.isStarting || session.saving)
                    if session.freeMode {
                        Text("Record a conversation").font(Theme.display(32))
                        TextField("Question (optional)", text: $session.customPrompt, axis: .vertical)
                            .textFieldStyle(.roundedBorder)
                            .disabled(recorder.isRecording || recorder.isStarting || session.saving)
                    } else {
                        QuestionBlock(question: session.question, number: session.questionNumber, answered: session.answerCount,
                                      name: name, mine: session.interview?.storyteller.isSelf == true,
                                      talking: recorder.isRecording)
                    }
                    if !session.freeMode, let q = session.question, !q.f.isEmpty {
                        DisclosureGroup(isExpanded: $showFollowUps) {
                            VStack(alignment: .leading, spacing: 10) {
                                ForEach(q.f, id: \.self) { f in
                                    HStack(alignment: .firstTextBaseline, spacing: 10) {
                                        Circle().fill(Theme.accent).frame(width: 6, height: 6).offset(y: -2).accessibilityHidden(true)
                                        Text(f).font(.body).foregroundStyle(Theme.text)
                                    }
                                }
                            }
                            .padding(.top, 10)
                            .frame(maxWidth: .infinity, alignment: .leading)
                        } label: {
                            Text(session.interview?.storyteller.isSelf == true ? "If you get stuck" : "If they go quiet").font(.callout.weight(.semibold)).foregroundStyle(Theme.text)
                        }
                        .padding(16)
                        .background(RoundedRectangle(cornerRadius: 18, style: .continuous).fill(Theme.surface2))
                    }
                }
                .padding(.horizontal, 16)
                .padding(.top, 4)
                .frame(maxWidth: 560, alignment: .leading)
                .frame(maxWidth: .infinity)
            }

            VStack(spacing: 14) {
                if let e = session.error { Text(e).font(.callout).foregroundStyle(Theme.danger).multilineTextAlignment(.center) }
                Text(statusText)
                    .font(.title3.monospacedDigit().weight(.semibold))
                    .foregroundStyle(recorder.isRecording ? Theme.text : Theme.muted)
                    .accessibilityHidden(true)
                RecordButton(isRecording: recorder.isRecording, level: recorder.level, elapsed: recorder.elapsed) {
                    if session.allowed || recorder.isRecording { Task { await session.toggle() } } else { askPermission = true }
                }
                .disabled(session.saving || recorder.isStarting || (!session.freeMode && session.question == nil && !recorder.isRecording))

                Group {
                    if session.answered {
                        Button(session.freeMode ? "Record another" : "Next question") { session.nextQuestion() }.buttonStyle(PrimaryButtonStyle())
                    } else if !session.freeMode {
                        Button("Another question") { session.anotherQuestion() }.buttonStyle(SecondaryButtonStyle())
                    }
                }
                .disabled(recorder.isRecording || recorder.isStarting || session.saving)
                .opacity(recorder.isRecording ? 0 : 1)
            }
            .padding(.horizontal, 20)
            .padding(.bottom, 16)
            .frame(maxWidth: 560)
        }
        .background(Theme.bg.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .navigationBarBackButtonHidden(recorder.isRecording || recorder.isStarting || session.saving)
        .toolbar(recorder.isRecording || recorder.isStarting || session.saving ? .hidden : .visible, for: .tabBar)
        .toolbar {
            if session.answerCount > 0 {
                ToolbarItem(placement: .topBarTrailing) {
                Button("Finish") {
                    path.removeLast()
                    path.append(.story(session.id))
                }
                .fontWeight(.semibold)
                .disabled(recorder.isRecording || session.saving || session.answerCount == 0)
                }
            }
        }
        .animation(.easeOut(duration: 0.2), value: session.answered)
        .sheet(isPresented: $askPermission) {
            RecordingPermissionSheet { yes in
                askPermission = false
                if yes { Task { if await session.allow() { await session.toggle() } } }
            }
        }
    }

    private var statusText: String {
        if recorder.isRecording { return recorder.elapsed.clock }
        if recorder.isStarting { return "Starting" }
        if session.saving { return "Saving" }
        if session.answered { return "Saved" }
        return "Tap to record"
    }
}

struct RecordButton: View {
    var isRecording: Bool
    var level: Double
    var elapsed: TimeInterval
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            ZStack {
                Circle()
                    .stroke(Theme.accent.opacity(0.35), lineWidth: 10)
                    .scaleEffect(isRecording ? 1 + level * 0.18 : 1)
                    .opacity(isRecording ? 1 : 0)
                Circle().fill(Theme.accent)
                    .padding(8)
                if isRecording {
                    RoundedRectangle(cornerRadius: 8).fill(Theme.onAccent).frame(width: 32, height: 32)
                } else {
                    Image(systemName: "mic.fill").font(.system(size: 34, weight: .semibold)).foregroundStyle(Theme.onAccent)
                }
            }
            .frame(width: 112, height: 112)
            .animation(.easeOut(duration: 0.1), value: level)
        }
        .buttonStyle(.plain)
        .accessibilityLabel(isRecording ? "Stop recording" : "Record the answer")
        .accessibilityValue(isRecording ? "Recording, \(Int(elapsed)) seconds" : "")
    }
}

/// The question on its chapter's colour, with the storyteller's character in the corner.
struct QuestionBlock: View {
    var question: Question?
    var number: Int
    var answered: Int
    var name: String
    var mine: Bool
    var talking: Bool

    var body: some View {
        let block = question.map { Block.forChapter($0.c) } ?? .honey
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Text(mine ? (question.map { QuestionBank.shared.chapterLabel($0.c) } ?? "") : "Ask \(name)")
                    .font(.caption.weight(.bold)).tracking(1).textCase(.uppercase)
                Spacer()
                Text("Question \(number)").font(.caption.weight(.bold)).tracking(1).textCase(.uppercase)
            }
            .foregroundStyle(Block.ink.opacity(0.7))
            Text(question?.q ?? (mine ? "That's every question." : "That's every question for \(name)."))
                .font(Theme.display(31, relativeTo: .title))
                .foregroundStyle(Block.ink)
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityAddTraits(.isHeader)

        }
        .padding([.top, .horizontal], 22)
        .padding(.bottom, 8)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill(block.color))
        .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
        .animation(.easeInOut(duration: 0.25), value: question?.id)
    }
}
