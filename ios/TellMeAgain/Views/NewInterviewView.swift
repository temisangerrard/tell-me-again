import SwiftUI

/// Before the first question: your name if it isn't known, and, when you're asking someone, who they are.
struct NewInterviewView: View {
    @EnvironmentObject private var store: Store
    @Binding var path: [Route]
    let mine: Bool

    @State private var myName = ""
    @State private var chosen: Person?
    @State private var newName = ""
    @State private var newRel = ""
    @State private var newCast: Cast?
    @State private var addingNew = false
    @FocusState private var focus: Field?
    enum Field { case me, newName }

    private var relations: [Relation] { QuestionBank.shared.relations.filter { $0.id != "self" } }
    private var people: [Person] { store.family.people.filter { !$0.isSelf } }
    private var knowsMe: Bool { !store.family.myName.isEmpty }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text(mine ? "What's your first name?" : "Who are you asking?")
                    .font(Theme.display(34, relativeTo: .largeTitle))
                    .accessibilityAddTraits(.isHeader)

                if mine {
                    nameField(nil, text: $myName, prompt: "Your name", field: .me)
                } else {
                    if !people.isEmpty {
                        VStack(spacing: 10) {
                            ForEach(people) { p in
                                PersonChoice(name: p.name, detail: QuestionBank.shared.relationLabel(p.rel), selected: chosen?.id == p.id && !addingNew, cast: p.cast) {
                                    chosen = p; addingNew = false; focus = nil
                                }
                            }
                            PersonChoice(name: "Someone new", detail: nil, selected: addingNew, systemImage: "plus") {
                                addingNew = true; chosen = nil; focus = .newName
                            }
                        }
                    }
                    if addingNew {
                        VStack(alignment: .leading, spacing: 20) {
                            nameField("Their name", text: $newName, prompt: "Mum, Grandpa Joe", field: .newName)
                            VStack(alignment: .leading, spacing: 8) {
                                Text("They're your").font(.subheadline.weight(.semibold))
                                FlowChips(options: relations, selected: $newRel)
                            }
                            VStack(alignment: .leading, spacing: 8) {
                                Text("Pick a character").font(.subheadline.weight(.semibold))
                                CastPicker(selected: Binding(get: { newCast ?? .suggested(for: newRel) }, set: { newCast = $0 }))
                            }
                        }
                    }
                    if !knowsMe {
                        nameField("Your first name", text: $myName, prompt: "Your name", field: .me)
                    }
                }
            }
            .padding(20)
            .frame(maxWidth: 560, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.bg.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            Button(mine ? "Start" : (teller.map { "Ask \($0.name)" } ?? "Start")) { begin() }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(!ready)
                .padding(.horizontal, 20).padding(.vertical, 12)
                .frame(maxWidth: 560).frame(maxWidth: .infinity)
                .background(Theme.bg)
        }
        .onAppear {
            myName = store.family.myName
            addingNew = people.isEmpty
            if mine || people.isEmpty { focus = mine ? .me : .newName }
        }
    }

    private func nameField(_ label: String?, text: Binding<String>, prompt: String, field: Field) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            if let label { Text(label).font(.subheadline.weight(.semibold)) }
            TextField("", text: text, prompt: Text(prompt))
                .font(.title2.weight(.semibold))
                .textContentType(field == .me ? .givenName : .name)
                .textInputAutocapitalization(.words)
                .submitLabel(.done)
                .focused($focus, equals: field)
                .padding(.vertical, 8)
                .overlay(alignment: .bottom) { Rectangle().fill(focus == field ? Theme.accent : Theme.line).frame(height: 2) }
                .accessibilityLabel(label ?? "Your first name")
        }
    }

    private var trimmedMe: String { myName.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var teller: Person? {
        if !addingNew { return chosen }
        let n = newName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !n.isEmpty, !newRel.isEmpty else { return nil }
        return Person(name: n, rel: newRel, avatar: (newCast ?? .suggested(for: newRel)).rawValue)
    }

    private var ready: Bool { !trimmedMe.isEmpty && (mine || teller != nil) }

    private func begin() {
        let id = mine ? store.startOwnInterview(myName: trimmedMe) : teller.flatMap { store.startInterview(teller: $0, myName: trimmedMe) }
        guard let id else { return }
        path.removeLast()
        path.append(.interview(id))
    }
}

struct PersonChoice: View {
    var name: String
    var detail: String?
    var selected: Bool
    var systemImage: String? = nil
    var cast: Cast? = nil
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 14) {
                if let systemImage {
                    Image(systemName: systemImage).font(.title3.weight(.semibold)).frame(width: 44, height: 44)
                        .background(Circle().fill(Theme.surface2))
                        .accessibilityHidden(true)
                } else if let cast {
                    CastView(cast: cast, size: 64)
                        .background(Circle().fill(selected ? Color.white.opacity(0.35) : Theme.surface2).padding(4))
                } else {
                    Initial(name: name)
                }
                VStack(alignment: .leading, spacing: 2) {
                    Text(name).font(.headline)
                    if let detail { Text(detail).font(.subheadline).foregroundStyle(selected ? Theme.onAccent.opacity(0.8) : Theme.muted) }
                }
                Spacer(minLength: 0)
            }
            .foregroundStyle(selected ? Theme.onAccent : Theme.text)
            .padding(14)
            .frame(maxWidth: .infinity, minHeight: 72, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 14).fill(selected ? Theme.accent : Theme.surface))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(selected ? .clear : Theme.line, lineWidth: 1.5))
            .contentShape(RoundedRectangle(cornerRadius: 14))
        }
        .buttonStyle(.plain)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

/// Relationship chips that wrap onto new lines.
struct FlowChips: View {
    var options: [Relation]
    @Binding var selected: String

    var body: some View {
        FlowLayout(spacing: 8) {
            ForEach(options) { r in
                let on = selected == r.id
                Button { selected = r.id } label: {
                    Text(r.label)
                        .font(.subheadline.weight(on ? .semibold : .regular))
                        .foregroundStyle(on ? Theme.onAccent : Theme.text)
                        .padding(.horizontal, 14).frame(minHeight: 40)
                        .background(Capsule().fill(on ? Theme.accent : Theme.surface2))
                }
                .buttonStyle(.plain)
                .accessibilityAddTraits(on ? .isSelected : [])
            }
        }
    }
}

struct FlowLayout: Layout {
    var spacing: CGFloat = 8

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        let width = proposal.width ?? .infinity
        var x: CGFloat = 0, y: CGFloat = 0, row: CGFloat = 0, widest: CGFloat = 0
        for s in subviews {
            let size = s.sizeThatFits(.unspecified)
            if x > 0, x + size.width > width { x = 0; y += row + spacing; row = 0 }
            x += size.width + spacing; row = max(row, size.height); widest = max(widest, x - spacing)
        }
        return CGSize(width: min(widest, width), height: y + row)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        var x = bounds.minX, y = bounds.minY, row: CGFloat = 0
        for s in subviews {
            let size = s.sizeThatFits(.unspecified)
            if x > bounds.minX, x + size.width > bounds.maxX { x = bounds.minX; y += row + spacing; row = 0 }
            s.place(at: CGPoint(x: x, y: y), proposal: ProposedViewSize(size))
            x += size.width + spacing; row = max(row, size.height)
        }
    }
}

/// The five characters, to choose who stands for a person.
struct CastPicker: View {
    @Binding var selected: Cast

    var body: some View {
        ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 10) {
                ForEach(Cast.allCases) { c in
                    let on = c == selected
                    Button { selected = c } label: {
                        CastView(cast: c, size: 76)
                            .padding(6)
                            .background(RoundedRectangle(cornerRadius: 20, style: .continuous).fill(on ? Block.honey.color : Theme.surface2))
                            .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).stroke(on ? Block.ink : .clear, lineWidth: 2))
                    }
                    .buttonStyle(PressScale())
                    .accessibilityLabel(c.label)
                    .accessibilityAddTraits(on ? [.isSelected] : [])
                }
            }
            .padding(.vertical, 2)
        }
    }
}
