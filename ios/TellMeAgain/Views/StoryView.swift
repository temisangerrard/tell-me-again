import AVFoundation
import SwiftUI

/// One interview's story: written up from the answers, editable, with the interview it came from underneath.
struct StoryView: View {
    @EnvironmentObject private var store: Store
    let id: UUID

    @State private var askConsent = false
    @State private var confirmRewrite = false
    @StateObject private var player = AnswerPlayer()

    init(id: UUID, confirmingRewrite: Bool = false) {
        self.id = id
        _confirmRewrite = State(initialValue: confirmingRewrite)
    }

    var body: some View {
        if let iv = store.interview(id) {
            ScrollView {
                VStack(alignment: .leading, spacing: 20) {
                    if (iv.story?.text ?? "").isEmpty {
                        Kicker(text: "\(iv.storyteller.name) · \(iv.startedAt.formatted(date: .long, time: .omitted))")
                    }
                    content(iv)
                    if !iv.savedAnswers.isEmpty {
                        InterviewLog(interview: iv, player: player).disabled(store.writing[id]?.active == true)
                    }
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
        if let state = store.writing[id], state.active {
            switch state {
            case .working(let step): WritingView(who: iv.storyteller.isSelf ? nil : iv.storyteller.name, step: step)
            case .checking(let items):
                NameCheckView(items: items, text: iv.savedAnswers.compactMap(\.text).joined(separator: " ")) { fixes in
                    store.finishNames(id, fixes: fixes)
                }
            case .failed: EmptyView()
            }
        } else if iv.story != nil {
            StoryEditor(interviewID: id, player: player)
            if !iv.savedAnswers.isEmpty {
                Button("Write it again") { confirmRewrite = true }.buttonStyle(SecondaryButtonStyle()).disabled(!store.canCreate)
            }
            if case .failed(let message) = store.writing[id] { Text(message).foregroundStyle(Theme.danger) }
        } else {
            let n = iv.savedAnswers.count
            Text("\(n) \(n == 1 ? "answer" : "answers") from \(iv.storyteller.isSelf ? "you" : iv.storyteller.name)")
                .font(Theme.display(30)).accessibilityAddTraits(.isHeader)
            if case .failed(let message) = store.writing[id] { Text(message).foregroundStyle(Theme.danger) }
            Button("Write up the story") { Task { await start() } }.buttonStyle(PrimaryButtonStyle()).disabled(n == 0 || !store.canCreate)
        }
    }

    private func start() async {
        guard store.canCreate else { return }
        guard store.consent.canWriteUp else { askConsent = true; return }
        player.stop()
        store.beginWriting(id)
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
    @ObservedObject var player: AnswerPlayer

    var body: some View {
        if let s = store.interview(interviewID)?.story {
            let _ = textSize // redraw the story's font when the text size changes
            let iv = store.interview(interviewID)
            VStack(alignment: .leading, spacing: 22) {
                if let iv, let file = iv.photoFile, let photo = UIImage(contentsOfFile: store.dir(iv.id).appendingPathComponent(file).path) {
                    Image(uiImage: photo).resizable().scaledToFit().accessibilityLabel("Story photo")
                }
                Text((iv?.storyteller.name ?? "") + " · " + (iv?.startedAt.formatted(date: .long, time: .omitted) ?? ""))
                    .font(.caption.weight(.semibold)).foregroundStyle(Theme.muted)
                TextField("Give it a title", text: binding(\.title), axis: .vertical)
                    .font(Theme.display(36)).foregroundStyle(Theme.text).accessibilityLabel("Story title")
                if !s.quote.isEmpty {
                    TextField("Quote", text: binding(\.quote), axis: .vertical)
                        .font(Theme.serifItalic(23)).foregroundStyle(Theme.text)
                        .padding(.leading, 14)
                        .overlay(alignment: .leading) { Rectangle().fill(Theme.accent).frame(width: 3) }
                        .accessibilityLabel("Story quote")
                    if let iv, let answer = iv.sourceAnswer(for: s.quote) {
                        Button(player.playing == answer.id ? "Pause original answer" : "Hear original answer", systemImage: player.playing == answer.id ? "pause.fill" : "play.fill") {
                            player.toggle(store.audioURL(answer, in: interviewID), id: answer.id)
                        }.font(.callout)
                    }
                }
                TextField("", text: binding(\.text), axis: .vertical)
                    .font(Theme.serif(19, relativeTo: .body))
                    .lineSpacing(6)
                    .foregroundStyle(Theme.text)
                    .accessibilityLabel("The story")
                    .accessibilityHint("Double tap to edit")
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
    @State private var dismissed = Set<String>()
    @FocusState private var focused: Int?

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text("Check the names")
                .font(Theme.display(30, relativeTo: .title))
                .accessibilityAddTraits(.isHeader)
            ForEach(Array(items.enumerated()), id: \.element.id) { i, item in
                if !dismissed.contains(item.id) {
                VStack(alignment: .leading, spacing: 6) {
                    HStack {
                        Text(item.label.uppercased()).font(.caption.weight(.bold)).foregroundStyle(Theme.accentText)
                        Spacer()
                        Button("Keep this spelling") { dismissed.insert(item.id) }.font(.callout)
                            .accessibilityLabel("Keep \(item.heard)")
                    }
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
            }
            Button("Write the story") {
                let fixes = items.enumerated().compactMap { i, item -> NameFix? in
                    guard !dismissed.contains(item.id), i < values.count else { return nil }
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
