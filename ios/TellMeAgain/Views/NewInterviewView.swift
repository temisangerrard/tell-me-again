import SwiftUI

/// Choose who is telling: someone already in the family, yourself, or someone new.
struct NewInterviewView: View {
    @EnvironmentObject private var store: Store
    @Binding var path: [Route]

    @State private var myName = ""
    @State private var chosen: Person?
    @State private var newName = ""
    @State private var newRel = ""
    @State private var addingNew = false
    @State private var askPermission = false
    @State private var error: String?
    @FocusState private var focus: Field?
    enum Field { case me, newName }

    private var relations: [Relation] { QuestionBank.shared.relations.filter { $0.id != "self" } }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text("Who's telling?")
                    .font(Theme.display(34, relativeTo: .largeTitle))
                    .accessibilityAddTraits(.isHeader)

                VStack(alignment: .leading, spacing: 8) {
                    Text("Your first name").font(.subheadline.weight(.semibold))
                    TextField("", text: $myName, prompt: Text("Your name"))
                        .font(.title2.weight(.semibold))
                        .textContentType(.givenName)
                        .submitLabel(.done)
                        .focused($focus, equals: .me)
                        .padding(.vertical, 8)
                        .overlay(alignment: .bottom) { Rectangle().fill(focus == .me ? Theme.accent : Theme.line).frame(height: 2) }
                }

                VStack(spacing: 10) {
                    ForEach(store.family.people.filter { !$0.isSelf }) { p in
                        PersonChoice(name: p.name, detail: QuestionBank.shared.relationLabel(p.rel), selected: chosen?.id == p.id && !addingNew) {
                            chosen = p; addingNew = false
                        }
                    }
                    PersonChoice(name: myName.isEmpty ? "Me" : "Me, \(myName)", detail: nil, selected: chosen?.isSelf == true && !addingNew) {
                        chosen = store.family.people.first(where: \.isSelf) ?? Person(name: myName, rel: "self"); addingNew = false
                    }
                    PersonChoice(name: "Someone new", detail: nil, selected: addingNew, systemImage: "plus") {
                        addingNew = true; chosen = nil; focus = .newName
                    }
                }

                if addingNew {
                    VStack(alignment: .leading, spacing: 16) {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Their name").font(.subheadline.weight(.semibold))
                            TextField("", text: $newName, prompt: Text("Mum, Grandpa Joe"))
                                .font(.title2.weight(.semibold))
                                .textInputAutocapitalization(.words)
                                .focused($focus, equals: .newName)
                                .padding(.vertical, 8)
                                .overlay(alignment: .bottom) { Rectangle().fill(focus == .newName ? Theme.accent : Theme.line).frame(height: 2) }
                        }
                        VStack(alignment: .leading, spacing: 8) {
                            Text("They are your").font(.subheadline.weight(.semibold))
                            FlowChips(options: relations, selected: $newRel)
                        }
                    }
                }

                if let error { Text(error).foregroundStyle(Theme.danger).font(.callout) }
            }
            .padding(20)
            .frame(maxWidth: 560, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(Theme.bg.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
        .safeAreaInset(edge: .bottom) {
            Button("Start") { askPermission = true }
                .buttonStyle(PrimaryButtonStyle())
                .disabled(!ready)
                .padding(.horizontal, 20).padding(.vertical, 12)
                .frame(maxWidth: 560).frame(maxWidth: .infinity)
                .background(Theme.bg)
        }
        .sheet(isPresented: $askPermission) {
            RecordingPermissionSheet { allowed in
                askPermission = false
                if allowed { Task { await begin() } }
            }
        }
        .onAppear { myName = store.family.myName }
    }

    private var trimmedMe: String { myName.trimmingCharacters(in: .whitespacesAndNewlines) }
    private var trimmedNew: String { newName.trimmingCharacters(in: .whitespacesAndNewlines) }

    private var ready: Bool {
        guard !trimmedMe.isEmpty else { return false }
        if addingNew { return !trimmedNew.isEmpty && !newRel.isEmpty }
        return chosen != nil
    }

    private func begin() async {
        guard await Recorder.requestPermission() else { error = RecorderError.noPermission.errorDescription; return }
        store.family.myName = trimmedMe
        var teller: Person
        if addingNew {
            teller = Person(name: trimmedNew, rel: newRel)
        } else if var p = chosen {
            if p.isSelf { p.name = trimmedMe }
            teller = p
        } else { return }
        store.upsertPerson(teller)
        let iv = Interview(storyteller: teller, asker: teller.isSelf ? "" : trimmedMe)
        store.save(iv)
        path.removeLast()
        path.append(.interview(iv.id))
    }
}

struct PersonChoice: View {
    var name: String
    var detail: String?
    var selected: Bool
    var systemImage: String? = nil
    var action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack(spacing: 14) {
                if let systemImage {
                    Image(systemName: systemImage).font(.title3.weight(.semibold)).frame(width: 44, height: 44)
                        .background(Circle().fill(Theme.surface2))
                        .accessibilityHidden(true)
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
