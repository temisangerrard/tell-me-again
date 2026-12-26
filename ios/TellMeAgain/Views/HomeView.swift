import SwiftUI

enum Route: Hashable {
    case newInterview(mine: Bool, free: Bool = false)
    case interview(UUID, free: Bool = false)
    case story(UUID)
}

struct HomeView: View {
    @EnvironmentObject private var store: Store
    @AppStorage("readingSize") private var readingSize = 0
    @State private var tab = 0
    @State private var path: [Route] = []
    @State private var tellOwn = false

    init(initialTab: Int = 0, initialPath: [Route] = []) {
        _tab = State(initialValue: initialTab)
        _path = State(initialValue: initialPath)
    }

    var body: some View {
        TabView(selection: $tab) {
            NavigationStack(path: $path) {
                ScrollView {
                    VStack(alignment: .leading, spacing: 24) {
                        nextUp
                        if !store.library.isEmpty {
                            ForEach(store.library) { iv in
                                NavigationLink(value: Route.story(iv.id)) { StoryTile(interview: iv, state: store.writing[iv.id]) }
                                    .buttonStyle(.plain)
                            }
                        }
                    }
                    .padding(20)
                    .frame(maxWidth: 620).frame(maxWidth: .infinity)
                }
                .background(Theme.bg)
                .navigationTitle("Stories")
                .toolbar {
                    ToolbarItem(placement: .topBarTrailing) {
                        if store.canCreate {
                            Button("Tell your own", systemImage: "square.and.pencil") { tellOwn = true }
                        }
                    }
                }
                .navigationDestination(for: Route.self) { route in
                    switch route {
                    case .newInterview(let mine, let free): NewInterviewView(path: $path, mine: mine, free: free)
                    case .interview(let id, let free): InterviewView(store: store, id: id, path: $path, free: free)
                    case .story(let id): StoryView(id: id)
                    }
                }
                .sheet(isPresented: $tellOwn) {
                    TellOwnView { id, record in
                        tellOwn = false
                        path.append(record ? .interview(id) : .story(id))
                    }
                }
            }
            .tabItem { Label("Stories", systemImage: "text.book.closed") }.tag(0)
            NavigationStack { BookView { tab = 0 } }
                .tabItem { Label("Book", systemImage: "book") }.tag(1)
            NavigationStack { SettingsView() }
                .tabItem { Label("Family", systemImage: "person.2") }.tag(2)
        }
        .environment(\.dynamicTypeSize, readingSize == 1 ? .xxLarge : readingSize == 2 ? .accessibility1 : systemTextSize)
    }

    @Environment(\.dynamicTypeSize) private var systemTextSize

    @ViewBuilder private var nextUp: some View {
        if !store.canCreate, let account = store.account {
            NavigationLink {
                SignInView(account: account, dismissOnSuccess: true)
            } label: {
                Label("Sign in to start a session", systemImage: "person.crop.circle")
                    .font(.headline)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(16)
                    .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 14))
            }
        } else if let p = store.family.people.first(where: { !$0.isSelf }) ?? store.family.people.first,
           let q = store.nextQuestion(for: p) {
            VStack(alignment: .leading, spacing: 16) {
                HStack {
                    Initial(name: p.name, size: 40)
                    Text(p.isSelf ? "Your next story" : "Next with \(p.name)").font(.headline)
                    Spacer()
                    Menu {
                        ForEach(store.family.people) { person in
                            Button(person.name) { begin(person) }
                        }
                        Button("Someone new") { path.append(.newInterview(mine: false)) }
                    } label: { Image(systemName: "person.badge.plus").frame(width: 44, height: 44) }
                    .accessibilityLabel("Choose storyteller")
                }
                Text(q.q).font(Theme.display(27)).fixedSize(horizontal: false, vertical: true)
                let done = store.answeredQuestionIDs(for: p).count
                let total = QuestionBank.shared.suggested(for: p.rel).count
                ProgressView(value: Double(done), total: Double(max(1, total))).tint(Theme.accentText)
                    .accessibilityLabel("Questions answered").accessibilityValue("\(done) of \(total)")
                Text("\(done) of \(total) questions answered").font(.caption).foregroundStyle(Theme.muted)
                Button("Start a session") { begin(p, free: true) }.buttonStyle(PrimaryButtonStyle())
                Button(p.isSelf ? "Record your answer" : "Ask \(p.name)") { begin(p) }
                    .buttonStyle(SecondaryButtonStyle())
            }
            .padding(20)
            .background(Theme.surface2, in: RoundedRectangle(cornerRadius: 16))
        } else {
            VStack(alignment: .leading, spacing: 18) {
                Text("Whose stories are we keeping?").font(Theme.display(32)).accessibilityAddTraits(.isHeader)
                Button("Start a session") { path.append(.newInterview(mine: false, free: true)) }.buttonStyle(PrimaryButtonStyle())
                Button("Ask someone") { path.append(.newInterview(mine: false)) }.buttonStyle(SecondaryButtonStyle())
                Button("Tell your own") { tellOwn = true }.buttonStyle(SecondaryButtonStyle())
            }
        }
    }

    private func begin(_ person: Person, free: Bool = false) {
        guard store.canCreate else { return }
        guard let id = store.startInterview(teller: person, myName: store.family.myName) else {
            path.append(.newInterview(mine: person.isSelf, free: free)); return
        }
        path.append(.interview(id, free: free))
    }
}

struct StoryTile: View {
    @EnvironmentObject private var store: Store
    var interview: Interview
    var state: WritingState?

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if let file = interview.photoFile, let photo = UIImage(contentsOfFile: store.dir(interview.id).appendingPathComponent(file).path) {
                Image(uiImage: photo).resizable().scaledToFill().frame(height: 170).clipped().accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 10) {
                Text(interview.storyteller.name.uppercased() + " · " + interview.startedAt.formatted(.dateTime.day().month(.abbreviated)))
                    .font(.caption.weight(.semibold)).tracking(1).foregroundStyle(Theme.muted)
                Text(interview.displayTitle).font(Theme.display(26)).foregroundStyle(Theme.text).multilineTextAlignment(.leading)
                if let state {
                    Label(state.label, systemImage: state.active ? "clock" : "exclamationmark.circle")
                        .font(.callout).foregroundStyle(Theme.accentText)
                } else if let story = interview.story {
                    Text(story.text).font(Theme.serif(17)).lineLimit(3).foregroundStyle(Theme.text).multilineTextAlignment(.leading)
                }
                if !interview.savedAnswers.isEmpty {
                    Label(interview.savedAnswers.reduce(0) { $0 + $1.duration }.clock, systemImage: "waveform")
                        .font(.caption.monospacedDigit()).foregroundStyle(Theme.muted)
                }
            }.padding(20)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(Theme.surface)
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.line))
        .accessibilityElement(children: .combine)
    }
}

struct PressScale: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label.opacity(configuration.isPressed ? 0.75 : 1)
    }
}
