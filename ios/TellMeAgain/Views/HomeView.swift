import SwiftUI

enum Route: Hashable {
    case newInterview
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
                VStack(alignment: .leading, spacing: 20) {
                    Text("Tell Me Again")
                        .font(Theme.display(40, relativeTo: .largeTitle))
                        .foregroundStyle(Theme.text)
                        .accessibilityAddTraits(.isHeader)
                        .padding(.top, 8)

                    let interviews = store.interviews.filter { !$0.savedAnswers.isEmpty }
                    if interviews.isEmpty {
                        Text("No stories yet. Start an interview with someone whose stories you want to keep.")
                            .foregroundStyle(Theme.muted)
                    } else {
                        LazyVStack(spacing: 12) {
                            ForEach(interviews) { iv in
                                NavigationLink(value: Route.story(iv.id)) { InterviewRow(interview: iv) }
                                    .buttonStyle(.plain)
                            }
                        }
                    }
                }
                .padding(.horizontal, 20)
                .padding(.bottom, 24)
                .frame(maxWidth: 560, alignment: .leading)
                .frame(maxWidth: .infinity)
            }
            .background(Theme.bg.ignoresSafeArea())
            .safeAreaInset(edge: .bottom) {
                Button("Start an interview") { path.append(.newInterview) }
                    .buttonStyle(PrimaryButtonStyle())
                    .padding(.horizontal, 20)
                    .padding(.vertical, 12)
                    .frame(maxWidth: 560)
                    .frame(maxWidth: .infinity)
                    .background(Theme.bg.overlay(alignment: .top) { Divider().overlay(Theme.line) })
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button { path.append(.settings) } label: { Image(systemName: "person.2") }
                        .accessibilityLabel("Family and privacy")
                }
            }
            .navigationDestination(for: Route.self) { r in
                switch r {
                case .newInterview: NewInterviewView(path: $path)
                case .interview(let id): InterviewView(store: store, id: id, path: $path)
                case .story(let id): StoryView(id: id)
                case .settings: SettingsView()
                }
            }
        }
    }
}

struct InterviewRow: View {
    var interview: Interview

    var body: some View {
        Card {
            HStack(spacing: 14) {
                Initial(name: interview.storyteller.name)
                VStack(alignment: .leading, spacing: 4) {
                    Text(interview.displayTitle)
                        .font(.headline)
                        .foregroundStyle(Theme.text)
                        .multilineTextAlignment(.leading)
                        .lineLimit(3)
                    Text(subtitle).font(.subheadline).foregroundStyle(Theme.muted)
                }
                Spacer(minLength: 0)
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var subtitle: String {
        let who = interview.storyteller.name
        let when = interview.startedAt.formatted(date: .abbreviated, time: .omitted)
        if let s = interview.story, !s.text.isEmpty {
            return "\(who) · \(when) · \(s.text.split(whereSeparator: \.isWhitespace).count) words"
        }
        let n = interview.savedAnswers.count
        return "\(who) · \(when) · \(n) \(n == 1 ? "answer" : "answers")"
    }
}
