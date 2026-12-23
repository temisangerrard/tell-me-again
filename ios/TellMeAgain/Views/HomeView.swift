import SwiftUI

enum Route: Hashable {
    case newInterview(mine: Bool)
    case interview(UUID)
    case story(UUID)
    case settings
}

struct HomeView: View {
    @EnvironmentObject private var store: Store
    @State private var path: [Route] = []

    var body: some View {
        NavigationStack(path: $path) {
            ScrollView {
                let interviews = store.interviews.filter { !$0.savedAnswers.isEmpty }
                VStack(alignment: .leading, spacing: 24) {
                    HStack(spacing: 10) {
                        Wordmark()
                        Spacer()
                        Button { path.append(.settings) } label: {
                            Image(systemName: "person.2").font(.title3.weight(.semibold))
                                .frame(width: 44, height: 44)
                        }
                        .foregroundStyle(Theme.text)
                        .accessibilityLabel("Family and privacy")
                    }

                    Text(interviews.isEmpty ? "Whose stories are we keeping?" : "Keep another story")
                        .font(Theme.display(interviews.isEmpty ? 40 : 28, relativeTo: .largeTitle))
                        .fixedSize(horizontal: false, vertical: true)
                        .accessibilityAddTraits(.isHeader)
                    HStack(spacing: 12) {
                        ChoiceBlock(title: "Mine", block: .honey, cast: [.aunty], big: interviews.isEmpty) { startMine() }
                        ChoiceBlock(title: "Someone else's", block: .sky, cast: others, big: interviews.isEmpty) {
                            path.append(.newInterview(mine: false))
                        }
                    }

                    if interviews.isEmpty {
                        ExampleTile()
                    } else {
                        Text("Stories")
                            .font(Theme.display(26, relativeTo: .title2))
                            .accessibilityAddTraits(.isHeader)
                            .padding(.top, 4)
                        LazyVStack(spacing: 14) {
                            ForEach(interviews) { iv in
                                NavigationLink(value: Route.story(iv.id)) { StoryTile(interview: iv) }
                                    .buttonStyle(PressScale())
                            }
                        }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 32)
                .frame(maxWidth: 560, alignment: .leading)
                .frame(maxWidth: .infinity)
            }
            .background(Theme.bg.ignoresSafeArea())
            .toolbar(.hidden, for: .navigationBar)
            .navigationDestination(for: Route.self) { r in
                switch r {
                case .newInterview(let mine): NewInterviewView(path: $path, mine: mine)
                case .interview(let id): InterviewView(store: store, id: id, path: $path)
                case .story(let id): StoryView(id: id)
                case .settings: SettingsView()
                }
            }
        }
    }
}

extension HomeView {
    /// Your own stories start straight away once the app knows your name.
    func startMine() {
        if let id = store.family.myName.isEmpty ? nil : store.startOwnInterview(myName: store.family.myName) {
            path.append(.interview(id))
        } else {
            path.append(.newInterview(mine: true))
        }
    }

    var others: [Cast] {
        var seen = Set<Cast>()
        let picked = (store.family.people.filter { !$0.isSelf }.map(\.cast) + [.gran, .dad]).filter { seen.insert($0).inserted }
        return Array(picked.prefix(2))
    }
}

/// One of the two ways in: your own stories, or someone else's.
struct ChoiceBlock: View {
    var title: String
    var block: Block
    var cast: [Cast]
    var big: Bool
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(alignment: .leading, spacing: 0) {
                Text(title)
                    .font(Theme.display(big ? 28 : 22, relativeTo: .title))
                    .foregroundStyle(Block.ink)
                    .multilineTextAlignment(.leading)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding([.top, .horizontal], 16)
                Spacer(minLength: 0)
                HStack(alignment: .bottom, spacing: -26) {
                    ForEach(cast) { c in CastView(cast: c, size: big ? 104 : 74) }
                }
                .frame(maxWidth: .infinity)
            }
            .frame(maxWidth: .infinity, minHeight: big ? 220 : 150, alignment: .topLeading)
            .background(RoundedRectangle(cornerRadius: 24, style: .continuous).fill(block.color))
            .contentShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        }
        .buttonStyle(PressScale())
        .accessibilityLabel(title)
    }
}

/// The app's name with the web app's mark: three coloured dots over a book.
struct Wordmark: View {
    var body: some View {
        HStack(spacing: 8) {
            VStack(spacing: 2) {
                HStack(spacing: 3) {
                    Circle().fill(Block.coral.color).frame(width: 7, height: 7)
                    Circle().fill(Block.honey.color).frame(width: 7, height: 7).offset(y: -3)
                    Circle().fill(Block.sky.color).frame(width: 7, height: 7)
                }
                Image(systemName: "book.pages.fill").font(.system(size: 18, weight: .bold)).foregroundStyle(Theme.text)
            }
            .accessibilityHidden(true)
            Text("Tell me again").font(Theme.display(22, relativeTo: .headline))
        }
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isHeader)
    }
}

/// A story as a magazine tile: its chapter's colour, the title, their words and who said them.
struct StoryTile: View {
    var interview: Interview

    var body: some View {
        let s = interview.story
        let written = !(s?.text.isEmpty ?? true)
        HStack(alignment: .bottom, spacing: 0) {
            VStack(alignment: .leading, spacing: 10) {
                Text(interview.storyteller.name.uppercased() + " · " + interview.startedAt.formatted(.dateTime.day().month(.abbreviated)).uppercased())
                    .font(.caption.weight(.bold)).tracking(1)
                    .foregroundStyle(written ? Block.ink.opacity(0.7) : Theme.muted)
                Text(interview.displayTitle)
                    .font(Theme.display(26, relativeTo: .title2))
                    .foregroundStyle(written ? Block.ink : Theme.text)
                    .multilineTextAlignment(.leading)
                    .lineLimit(3)
                if let q = s?.quote, !q.isEmpty {
                    Text("“\(q)”")
                        .font(Theme.serifItalic(17, relativeTo: .callout))
                        .foregroundStyle(Block.ink.opacity(0.85))
                        .lineLimit(3)
                        .multilineTextAlignment(.leading)
                } else if !written {
                    let n = interview.savedAnswers.count
                    Text("\(n) \(n == 1 ? "answer" : "answers") · ready to write up")
                        .font(.subheadline.weight(.semibold)).foregroundStyle(Theme.accentText)
                }
            }
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            CastView(cast: interview.storyteller.cast, size: 92)
                .padding(.trailing, 6)
        }
        .background(RoundedRectangle(cornerRadius: 24, style: .continuous).fill(written ? interview.block.color : Theme.surface2))
        .contentShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// What an interview turns into, shown until there's a story of your own.
struct ExampleTile: View {
    var body: some View {
        HStack(alignment: .bottom, spacing: 0) {
            VStack(alignment: .leading, spacing: 10) {
                Text("EXAMPLE").font(.caption.weight(.bold)).tracking(1).foregroundStyle(Block.ink.opacity(0.7))
                Text("The Red Door").font(Theme.display(26, relativeTo: .title2)).foregroundStyle(Block.ink)
                Text("“We laughed so much that my mother had to take the picture twice.”")
                    .font(Theme.serifItalic(17, relativeTo: .callout))
                    .foregroundStyle(Block.ink.opacity(0.85))
                    .fixedSize(horizontal: false, vertical: true)
            }
            .padding(20)
            .frame(maxWidth: .infinity, alignment: .leading)
            CastView(cast: .mum, size: 92).padding(.trailing, 6)
        }
        .background(RoundedRectangle(cornerRadius: 24, style: .continuous).fill(Block.coral.color))
        .accessibilityElement(children: .combine)
    }
}

struct PressScale: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.98 : 1)
            .animation(.spring(response: 0.25, dampingFraction: 0.7), value: configuration.isPressed)
    }
}
