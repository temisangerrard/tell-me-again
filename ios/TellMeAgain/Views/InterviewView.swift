import SwiftUI

/// Runs one interview: a question at a time, each answer recorded to its own file on this phone.
@MainActor
final class InterviewSession: ObservableObject {
    @Published private(set) var question: Question?
    @Published private(set) var answered = false
    @Published private(set) var saving = false
    @Published var error: String?
    let recorder = Recorder()

    private let store: Store
    let id: UUID
    private var plan: QuestionPlan
    private var current: Answer?

    init(store: Store, id: UUID) {
        self.store = store
        self.id = id
        let iv = store.interview(id)
        plan = QuestionPlan(bank: .shared, rel: iv?.storyteller.rel)
        for a in iv?.answers ?? [] { if let qid = a.questionID { plan.asked.insert(qid) } }
        question = plan.next(answered: answerCount)
        recorder.onInterrupted = { [weak self] in Task { await self?.stop() } }
    }

    var interview: Interview? { store.interview(id) }
    var answerCount: Int { interview?.savedAnswers.count ?? 0 }
    var questionNumber: Int { answerCount + (answered ? 0 : 1) }

    func toggle() async {
        if recorder.isRecording { await stop() } else if !recorder.isStarting { await start() }
    }

    private func start() async {
        guard var iv = interview else { return }
        error = nil
        let a = Answer(question: question?.q ?? "", questionID: question?.id)
        iv.answers.append(a)
        store.save(iv) // on record before a sound is made, so a take survives the app being stopped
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
        catch { self.error = "That answer couldn't be saved. Try recording it again."; return }
        guard var iv = interview, let i = iv.answers.firstIndex(where: { $0.id == a.id }) else { return }
        if secs < 0.5 {
            iv.answers.remove(at: i) // a tap, not an answer
            try? FileManager.default.removeItem(at: out)
        } else {
            iv.answers[i].duration = secs
            iv.answers[i].state = .saved
            answered = true
            if let q = question { plan.markAsked(q) }
        }
        store.save(iv)
        try? FileManager.default.removeItem(at: raw)
    }

    func nextQuestion() {
        answered = false
        question = plan.next(answered: answerCount)
    }

    func anotherQuestion() {
        if let q = question { plan.markSkipped(q) }
        question = plan.next(answered: answerCount)
    }
}

struct InterviewView: View {
    @StateObject private var session: InterviewSession
    @Binding var path: [Route]

    init(store: Store, id: UUID, path: Binding<[Route]>) {
        _session = StateObject(wrappedValue: InterviewSession(store: store, id: id))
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

    var body: some View {
        let name = session.interview?.storyteller.name ?? ""
        VStack(spacing: 0) {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    Kicker(text: "Question \(session.questionNumber) · \(name)")
                    if let q = session.question {
                        Text(q.q)
                            .font(Theme.display(30, relativeTo: .title))
                            .foregroundStyle(Theme.text)
                            .fixedSize(horizontal: false, vertical: true)
                            .accessibilityAddTraits(.isHeader)
                        if !q.f.isEmpty {
                            DisclosureGroup("Follow-ups", isExpanded: $showFollowUps) {
                                VStack(alignment: .leading, spacing: 8) {
                                    ForEach(q.f, id: \.self) { Text($0).foregroundStyle(Theme.text) }
                                }
                                .padding(.top, 8)
                                .frame(maxWidth: .infinity, alignment: .leading)
                            }
                            .font(.callout.weight(.semibold))
                            .foregroundStyle(Theme.muted)
                        }
                    } else {
                        Text("That's every question for \(name).")
                            .font(Theme.display(30, relativeTo: .title))
                    }
                }
                .padding(20)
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
                    Task { await session.toggle() }
                }
                .disabled(session.saving || recorder.isStarting || (session.question == nil && !recorder.isRecording))

                Group {
                    if session.answered {
                        Button("Next question") { session.nextQuestion() }.buttonStyle(PrimaryButtonStyle())
                    } else {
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
        .navigationBarBackButtonHidden(recorder.isRecording)
        .toolbar {
            ToolbarItem(placement: .topBarTrailing) {
                Button("Finish") {
                    path.removeLast()
                    path.append(.story(session.id))
                }
                .fontWeight(.semibold)
                .disabled(recorder.isRecording || session.saving || session.answerCount == 0)
            }
        }
        .animation(.easeOut(duration: 0.2), value: session.answered)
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
