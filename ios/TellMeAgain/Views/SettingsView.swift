import SwiftUI

/// Family and privacy: your name, the names speech-to-text needs, consent, and deleting everything.
struct SettingsView: View {
    @EnvironmentObject private var store: Store
    @State private var confirmDelete = false

    var body: some View {
        Form {
            Section("You") {
                TextField("Your first name", text: $store.family.myName)
                    .textContentType(.givenName)
            }
            Section {
                TextField("Names and places", text: $store.family.hints, axis: .vertical)
                TextField("Where the family comes from", text: $store.family.roots, axis: .vertical)
            } header: {
                Text("Names")
            }
            Section("People") {
                ForEach(store.family.people) { p in
                    HStack {
                        Text(p.name)
                        Spacer()
                        Text(QuestionBank.shared.relationLabel(p.rel)).foregroundStyle(Theme.muted)
                    }
                }
                .onDelete { store.family.people.remove(atOffsets: $0) }
            }
            Section("Privacy") {
                Toggle("Write up stories", isOn: Binding(
                    get: { store.consent.canWriteUp },
                    set: { $0 ? store.consent.grant() : store.consent.withdraw() }))
                    .tint(Theme.accent)
                NavigationLink("Privacy notice") { PrivacyView() }
            }
            Section {
                Button("Delete everything", role: .destructive) { confirmDelete = true }
            }
        }
        .scrollContentBackground(.hidden)
        .background(Theme.bg.ignoresSafeArea())
        .navigationTitle("Family")
        .confirmationDialog("Delete every recording, story and name on this phone? This can't be undone.", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete everything", role: .destructive) { store.deleteEverything() }
        }
    }
}

/// The privacy notice, matching the web app's (js/privacy.js), for what the iOS app does.
struct PrivacyView: View {
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 14) {
                Text("Privacy").font(Theme.display(34, relativeTo: .largeTitle)).accessibilityAddTraits(.isHeader)
                Text("Version \(Consent.version)").font(.footnote).foregroundStyle(Theme.muted)
                section("Who's responsible", "Tell Me Again is made by Settley Studio, run by Temisan Agbajoh, which is responsible for any information described here. Write to temisan@settley.co for anything below.")
                section("What we hold", "On your phone: your family details, recordings and written-out words. We never see these.\n\nIf you turn a recording into text, that audio is sent to Cloudflare's speech-to-text service and the words come back. Then the questions and the words go to a writing model on Cloudflare, which writes them up as one story. Cloudflare says it keeps no data from these services, and we keep neither the audio nor the words.\n\nTo stop abuse we briefly count requests per internet address, using a scrambled version of it that is erased after the limit window. Our host, Cloudflare, handles every request and may keep standard server records for security.")
                section("Why, and your say", "Recordings of a person's voice and what they say about health, faith, family and history can be sensitive. So we only send audio anywhere after you say yes, and you can say no and still record. Say yes again or withdraw any time under Family. Only record people who know and are happy about it.")
                section("Your rights", "You can fix any text the app wrote, delete everything and withdraw consent, all under Family, without asking us. You can also ask us by email, and you can complain to your data protection authority.")
                section("Tracking", "No advertising, analytics or tracking tools.")
                section("Children", "Don't record anyone under 16 unless a parent or guardian is happy with it and present.")
            }
            .padding(20)
            .frame(maxWidth: 620, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.bg.ignoresSafeArea())
        .navigationBarTitleDisplayMode(.inline)
    }

    private func section(_ title: String, _ body: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(title).font(.headline).accessibilityAddTraits(.isHeader)
            Text(body).foregroundStyle(Theme.text)
        }
        .padding(.top, 6)
    }
}
