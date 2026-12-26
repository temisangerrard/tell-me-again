import SwiftUI

/// Before the first question: your name if it isn't known, and, when you're asking someone, who they are.
struct NewInterviewView: View {
    @EnvironmentObject private var store: Store
    @Binding var path: [Route]
    let mine: Bool
    var free = false

    @State private var myName = ""
    @State private var chosen: Person?
    @State private var newName = ""
    @State private var newRel = ""
    @State private var birthYear = ""
    @State private var grewUp = ""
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
                    PersonContextFields(birthYear: $birthYear, grewUp: $grewUp)
                } else {
                    if !people.isEmpty {
                        VStack(spacing: 10) {
                            ForEach(people) { p in
                                PersonChoice(name: p.name, detail: QuestionBank.shared.relationLabel(p.rel), selected: chosen?.id == p.id && !addingNew) {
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
                                Picker("Relationship", selection: $newRel) {
                                    Text("Choose relationship").tag("")
                                    ForEach(relations) { Text($0.label).tag($0.id) }
                                }
                                .pickerStyle(.menu)
                                .frame(minHeight: 44)
                            }
                            PersonContextFields(birthYear: $birthYear, grewUp: $grewUp)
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
        return Person(name: n, rel: newRel, birthYear: Int(birthYear), grewUp: grewUp.trimmingCharacters(in: .whitespacesAndNewlines))
    }

    private var ready: Bool { store.canCreate && !trimmedMe.isEmpty && (mine || teller != nil) }

    private func begin() {
        let id = mine ? store.startOwnInterview(myName: trimmedMe) : teller.flatMap { store.startInterview(teller: $0, myName: trimmedMe) }
        guard let id else { return }
        if mine, var iv = store.interview(id) {
            iv.storyteller.birthYear = Int(birthYear)
            iv.storyteller.grewUp = grewUp
            store.updatePerson(iv.storyteller)
        }
        path.removeLast()
        path.append(.interview(id, free: free))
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

struct PersonContextFields: View {
    @Binding var birthYear: String
    @Binding var grewUp: String

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            TextField("Birth year", text: $birthYear)
                .keyboardType(.numberPad).onChange(of: birthYear) { _, value in birthYear = String(value.filter(\.isNumber).prefix(4)) }
            TextField("Where they grew up", text: $grewUp)
                .textInputAutocapitalization(.words)
        }
        .textFieldStyle(.roundedBorder)
    }
}
