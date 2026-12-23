import AVFoundation
import SwiftUI

/// One interview's story: written up from the answers, editable, with the interview it came from underneath.
struct StoryView: View {
    @EnvironmentObject private var store: Store
    let id: UUID

    enum Phase {
        case idle
        case working(String)
        case checking([NameCheck], CheckedContinuation<[NameFix], Never>)
        case failed(String)
    }
    @State private var phase: Phase = .idle
    @State private var askConsent = false
    @State private var confirmRewrite = false
    @StateObject private var player = AnswerPlayer()

    var body: some View {
        if let iv = store.interview(id) {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    if (iv.story?.text ?? "").isEmpty {
                        Kicker(text: "\(iv.storyteller.name) · \(iv.startedAt.formatted(date: .long, time: .omitted))")
                    }
                    content(iv)
                    InterviewLog(interview: iv, player: player)
                }
                .padding(20)
                .frame(maxWidth: 620, alignment: .leading)
                .frame(maxWidth: .infinity)
            }
            .scrollDismissesKeyboard(.interactively)
            .background(Theme.bg.ignoresSafeArea())
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                if let s = iv.story, !s.text.isEmpty {
                    ToolbarItem(placement: .topBarTrailing) {
                        ShareLink(item: shareText(iv, s)) { Image(systemName: "square.and.arrow.up") }
                            .accessibilityLabel("Share the story")
                    }
                }
            }
            .sheet(isPresented: $askConsent) {
                WriteUpConsentSheet(mine: iv.storyteller.isSelf) { yes in
                    askConsent = false
                    if yes { store.consent.grant(); Task { await start() } }
                }
            }
            .confirmationDialog("Write it again from the interview? Your edits to this story will be replaced.", isPresented: $confirmRewrite, titleVisibility: .visible) {
                Button("Write it again", role: .destructive) { Task { await start() } }
            }
            .onDisappear { player.stop() }
        } else {
            Text("This interview was deleted.").foregroundStyle(Theme.muted)
        }
    }

    @ViewBuilder
    private func content(_ iv: Interview) -> some View {
        switch phase {
        case .working(let step):
            WritingView(who: iv.storyteller.isSelf ? nil : iv.storyteller.name, step: step)
        case .checking(let items, let c):
            NameCheckView(items: items, text: iv.savedAnswers.compactMap(\.text).joined(separator: " ")) { fixes in
                phase = .working(iv.storyteller.isSelf ? "Writing your story" : "Writing \(iv.storyteller.name)'s story")
                c.resume(returning: fixes)
            }
        case .idle, .failed:
            if let s = iv.story, !s.text.isEmpty {
                StoryEditor(interviewID: id)
                Button("Write it again") { if s.edited { confirmRewrite = true } else { Task { await start() } } }
                    .buttonStyle(SecondaryButtonStyle())
                if case .failed(let m) = phase { Text(m).foregroundStyle(Theme.danger).font(.callout) }
            } else {
                let n = iv.savedAnswers.count
                Text("\(n) \(n == 1 ? "answer" : "answers") from \(iv.storyteller.isSelf ? "you" : iv.storyteller.name)")
                    .font(Theme.display(30, relativeTo: .title))
                    .accessibilityAddTraits(.isHeader)
                if case .failed(let m) = phase { Text(m).foregroundStyle(Theme.danger).font(.callout) }
                Button(isFailed ? "Try again" : "Write up the story") { Task { await start() } }
                    .buttonStyle(PrimaryButtonStyle())
                    .disabled(n == 0)
            }
        }
    }

    private var isFailed: Bool { if case .failed = phase { return true } else { return false } }

    private func start() async {
        guard store.consent.canWriteUp else { askConsent = true; return }
        player.stop()
        phase = .working("Getting ready")
        do {
            try await store.writeUp(id, step: { phase = .working($0) }, check: { items in
                await withCheckedContinuation { c in phase = .checking(items, c) }
            })
            phase = .idle
            UIAccessibility.post(notification: .screenChanged, argument: nil)
        } catch {
            phase = .failed((error as? LocalizedError)?.errorDescription ?? "Couldn't write the story. Please try again.")
        }
    }

    private func shareText(_ iv: Interview, _ s: Story) -> String {
        [s.title, s.text, "— \(iv.storyteller.name)"].filter { !$0.isEmpty }.joined(separator: "\n\n")
    }
}

struct WritingView: View {
    var who: String?
    var step: String
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            ProgressView().tint(Theme.accent).controlSize(.large)
            Text(who.map { "Writing up \($0)'s story" } ?? "Writing up your story").font(Theme.display(28, relativeTo: .title))
            Text(step).foregroundStyle(Theme.muted)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(.vertical, 24)
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.updatesFrequently)
    }
}

/// The story itself, as editable text: title, the quote, and the prose.
struct StoryEditor: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dynamicTypeSize) private var textSize
    let interviewID: UUID

    var body: some View {
        if let s = store.interview(interviewID)?.story {
            let _ = textSize // redraw the story's font when the text size changes
            let iv = store.interview(interviewID)
            VStack(alignment: .leading, spacing: 22) {
                VStack(alignment: .leading, spacing: 14) {
                    Text((iv?.storyteller.name ?? "").uppercased() + " · " + (iv?.startedAt.formatted(.dateTime.day().month(.wide).year()) ?? "").uppercased())
                        .font(.caption.weight(.bold)).tracking(1)
                        .foregroundStyle(Block.ink.opacity(0.7))
                    TextField("Give it a title", text: binding(\.title), axis: .vertical)
                        .font(Theme.display(36, relativeTo: .largeTitle))
                        .foregroundStyle(Block.ink)
                        .accessibilityLabel("Story title")
                    HStack(alignment: .bottom, spacing: 4) {
                        if !s.quote.isEmpty {
                            Text("“\(s.quote)”")
                                .font(Theme.serifItalic(21, relativeTo: .title3))
                                .foregroundStyle(Block.ink)
                                .fixedSize(horizontal: false, vertical: true)
                                .padding(.bottom, 18)
                                .accessibilityLabel("Quote: \(s.quote)")
                        }
                        Spacer(minLength: 0)
                        if let iv { CastView(cast: iv.storyteller.cast, size: 110).padding(.bottom, -10) }
                    }
                }
                .padding([.top, .horizontal], 22)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(RoundedRectangle(cornerRadius: 28, style: .continuous).fill((iv?.block ?? .honey).color))
                .clipShape(RoundedRectangle(cornerRadius: 28, style: .continuous))
                TextField("", text: binding(\.text), axis: .vertical)
                    .font(Theme.serif(19, relativeTo: .body))
                    .lineSpacing(6)
                    .foregroundStyle(Theme.text)
                    .accessibilityLabel("The story")
                    .accessibilityHint("Double tap to edit")
                if s.edited { Text("Edited by you.").font(.footnote).foregroundStyle(Theme.muted) }
            }
        }
    }

    private func binding(_ key: WritableKeyPath<Story, String>) -> Binding<String> {
        Binding(
            get: { store.interview(interviewID)?.story?[keyPath: key] ?? "" },
            set: { v in
                guard var iv = store.interview(interviewID), var s = iv.story, s[keyPath: key] != v else { return }
                s[keyPath: key] = key == \Story.title ? v.replacingOccurrences(of: "\n", with: " ") : v
                s.edited = true
                iv.story = s
                store.save(iv)
            })
    }
}

/// "Check the names": each word as it was heard, a few words around it, and a box with the best guess.
struct NameCheckView: View {
    var items: [NameCheck]
    var text: String
    var done: ([NameFix]) -> Void
    @State private var values: [String] = []
    @FocusState private var focused: Int?

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Check the names")
                .font(Theme.display(30, relativeTo: .title))
                .accessibilityAddTraits(.isHeader)
            ForEach(Array(items.enumerated()), id: \.element.id) { i, item in
                VStack(alignment: .leading, spacing: 6) {
                    Text(item.label.uppercased()).font(.caption.weight(.bold)).foregroundStyle(Theme.accentText)
                    if let c = Names.context(of: item.heard, in: text) {
                        (Text(c.before) + Text(c.word).bold() + Text(c.after))
                            .font(.callout).foregroundStyle(Theme.muted)
                    }
                    TextField(item.heard, text: Binding(get: { i < values.count ? values[i] : "" }, set: { if i < values.count { values[i] = String($0.prefix(60)) } }))
                        .font(.title3.weight(.semibold))
                        .textInputAutocapitalization(.words)
                        .autocorrectionDisabled()
                        .focused($focused, equals: i)
                        .padding(.vertical, 6)
                        .overlay(alignment: .bottom) { Rectangle().fill(focused == i ? Theme.accent : Theme.line).frame(height: 2) }
                        .accessibilityLabel("\(item.label) heard as \(item.heard)")
                }
            }
            Button("Write the story") {
                let fixes = items.enumerated().compactMap { i, item -> NameFix? in
                    let to = values[i].split(whereSeparator: \.isWhitespace).joined(separator: " ")
                    return to.isEmpty || to == item.heard ? nil : NameFix(heard: item.heard, to: to)
                }
                done(fixes)
            }
            .buttonStyle(PrimaryButtonStyle())
        }
        .onAppear { values = items.map { $0.guess.isEmpty ? $0.heard : $0.guess } }
    }
}

/// The answers the story came from: each question, its recording and its words, which can be corrected.
struct InterviewLog: View {
    @EnvironmentObject private var store: Store
    var interview: Interview
    @ObservedObject var player: AnswerPlayer
    @State private var open = false

    var body: some View {
        let answers = interview.savedAnswers
        DisclosureGroup(isExpanded: Binding(get: { open || interview.story == nil }, set: { open = $0 })) {
            VStack(alignment: .leading, spacing: 14) {
                ForEach(answers) { a in
                    Card {
                        VStack(alignment: .leading, spacing: 10) {
                            Text(a.question.isEmpty ? "Free story" : a.question).font(.headline)
                            HStack {
                                Button {
                                    player.toggle(store.audioURL(a, in: interview.id), id: a.id)
                                } label: {
                                    Label(player.playing == a.id ? "Pause" : "Play", systemImage: player.playing == a.id ? "pause.fill" : "play.fill")
                                        .font(.subheadline.weight(.semibold))
                                }
                                .accessibilityLabel(player.playing == a.id ? "Pause the answer" : "Play the answer")
                                Spacer()
                                Text(a.duration.clock).font(.subheadline.monospacedDigit()).foregroundStyle(Theme.muted)
                                    .accessibilityLabel("\(Int(a.duration)) seconds")
                            }
                            if a.text != nil {
                                TextField("", text: textBinding(a), axis: .vertical)
                                    .font(.body)
                                    .foregroundStyle(Theme.text)
                                    .accessibilityLabel("Words of this answer")
                            }
                        }
                    }
                }
            }
            .padding(.top, 10)
        } label: {
            HStack {
                Text("The interview").font(.headline).foregroundStyle(Theme.text)
                Text("\(answers.count) \(answers.count == 1 ? "answer" : "answers")").font(.subheadline).foregroundStyle(Theme.muted)
            }
        }
        .padding(.top, 8)
    }

    private func textBinding(_ a: Answer) -> Binding<String> {
        Binding(
            get: { store.interview(interview.id)?.answers.first { $0.id == a.id }?.text ?? "" },
            set: { v in
                guard var iv = store.interview(interview.id), let i = iv.answers.firstIndex(where: { $0.id == a.id }), iv.answers[i].text != v else { return }
                iv.answers[i].text = v
                iv.answers[i].textSource = .edited
                store.save(iv)
            })
    }
}

@MainActor
final class AnswerPlayer: NSObject, ObservableObject, AVAudioPlayerDelegate {
    @Published private(set) var playing: UUID?
    private var player: AVAudioPlayer?

    func toggle(_ url: URL, id: UUID) {
        if playing == id { stop(); return }
        stop()
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio)
        try? AVAudioSession.sharedInstance().setActive(true)
        guard let p = try? AVAudioPlayer(contentsOf: url) else { return }
        p.delegate = self
        p.play()
        player = p
        playing = id
    }

    func stop() {
        player?.stop(); player = nil; playing = nil
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in self.stop() }
    }
}
