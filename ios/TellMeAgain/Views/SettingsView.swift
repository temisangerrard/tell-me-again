import SwiftUI
import UniformTypeIdentifiers

struct BackupDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var data: Data
    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else { throw LibraryError.invalidBackup }
        self.data = data
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}

struct SettingsView: View {
    @EnvironmentObject private var store: Store
    @AppStorage("readingSize") private var readingSize = 0
    @State private var confirmDelete = false
    @State private var showConsent = false
    @State private var exporting = false
    @State private var importing = false
    @State private var document: BackupDocument?
    @State private var snapshotDate: Date?
    @State private var snapshotRevisions: [String: String] = [:]
    @State private var restore: LibraryBackup?
    @State private var error: String?
    @State private var newWord = ""
    @State private var showBackupOptions = false
    @State private var backupPassphrase = ""
    @State private var repeatPassphrase = ""
    @State private var encryptedImport: Data?
    @State private var importPassphrase = ""
    @State private var processingBackup = false
    @State private var confirmPlain = false
    @State private var exportName = "Tell Me Again protected backup"

    var body: some View {
        Form {
            if let account = store.account { AccountSettingsSection(account: account) }
            Section("You") {
                TextField("Your first name", text: $store.family.myName).textContentType(.givenName)
            }
            Section("People") {
                ForEach(store.family.people) { p in
                    NavigationLink { PersonEditor(person: p) } label: {
                        HStack(spacing: 12) {
                            Initial(name: p.name)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(p.name).font(.headline).fixedSize(horizontal: false, vertical: true)
                                Text([QuestionBank.shared.relationLabel(p.rel), p.birthYear.map(String.init), p.grewUp].compactMap { $0 }.filter { !$0.isEmpty }.joined(separator: " · "))
                                    .font(.subheadline).foregroundStyle(Theme.muted)
                            }
                        }
                    }
                }
            }
            Section("Family words") {
                ForEach(words, id: \.self) { word in Text(word) }
                    .onDelete { offsets in
                        var list = words; list.remove(atOffsets: offsets); store.family.hints = list.joined(separator: ", ")
                    }
                HStack {
                    TextField("Name, place or family word", text: $newWord).autocorrectionDisabled()
                    Button("Add") {
                        store.family.hints = Names.addingFixes([NameFix(heard: "", to: newWord.trimmingCharacters(in: .whitespacesAndNewlines))], to: store.family.hints)
                        newWord = ""
                    }.disabled(newWord.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                }
                NavigationLink("Edit spellings") { Form { TextField("Family words", text: $store.family.hints, axis: .vertical) }.navigationTitle("Family words") }
                TextField("Where the family comes from", text: $store.family.roots, axis: .vertical)
            }
            Section("Reading") {
                Picker("Text size", selection: $readingSize) {
                    Text("Follow phone").tag(0)
                    Text("Larger").tag(1)
                    Text("Largest").tag(2)
                }
            }
            Section("Backup") {
                if store.needsBackup { Text("Save a backup of your latest stories.").foregroundStyle(Theme.muted) }
                if let last = store.lastBackup { Text("Last saved \(last.formatted(date: .abbreviated, time: .shortened))").font(.callout) }
                Button("Save backup") { showBackupOptions = true }.disabled(processingBackup)
                if showBackupOptions {
                    SecureField("Passphrase (8+ characters)", text: $backupPassphrase).textContentType(.newPassword)
                    SecureField("Repeat passphrase", text: $repeatPassphrase).textContentType(.newPassword)
                    Button("Export protected backup") { backup(passphrase: backupPassphrase) }
                        .disabled(backupPassphrase.utf16.count < 8 || repeatPassphrase != backupPassphrase || processingBackup)
                    Button("Export without a passphrase") { confirmPlain = true }.disabled(processingBackup)
                    Button("Cancel", role: .cancel) { showBackupOptions = false; backupPassphrase = ""; repeatPassphrase = "" }
                }
                Button("Restore backup") { importing = true }.disabled(processingBackup)
                if encryptedImport != nil {
                    SecureField("Backup passphrase", text: $importPassphrase).textContentType(.password)
                    Button("Open backup") { openProtected() }.disabled(importPassphrase.utf16.count < 8 || processingBackup)
                    Button("Cancel restore", role: .cancel) { encryptedImport = nil; importPassphrase = "" }.disabled(processingBackup)
                }
                if processingBackup { ProgressView() }
            }
            Section("Privacy") {
                Toggle("Transcribe and write stories", isOn: Binding(get: { store.consent.canWriteUp }, set: { on in
                    if on { showConsent = true } else { store.consent.withdraw(); for id in Array(store.writing.keys) { store.cancelWriting(id) } }
                }))
                NavigationLink("Privacy notice") { PrivacyView() }
                Link("Support", destination: URL(string: "https://tellagain.app/ios-support")!)
            }
            if let error { Section { Text(error).foregroundStyle(Theme.danger) } }
            Section { Button("Delete everything", role: .destructive) { confirmDelete = true } }
        }
        .scrollContentBackground(.hidden).background(Theme.bg)
        .navigationTitle("Family")
        .confirmationDialog("Delete every recording, story and name on this phone? This can't be undone.", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Delete everything", role: .destructive) { store.deleteEverything() }
        }
        .sheet(isPresented: $showConsent) {
            WriteUpConsentSheet { yes in showConsent = false; if yes { store.consent.grant() } }
        }
        .confirmationDialog("Export without a passphrase?", isPresented: $confirmPlain, titleVisibility: .visible) {
            Button("Export unprotected backup", role: .destructive) { backup(passphrase: nil) }
        } message: { Text("Anyone with the file can read your family's stories and recordings.") }
        .fileExporter(isPresented: $exporting, document: document, contentType: .json, defaultFilename: exportName) { result in
            if case .success = result, let date = snapshotDate { store.markBackupSaved(date, revisions: snapshotRevisions) }
            if case .failure(let e) = result { error = e.localizedDescription }
            document = nil
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            do {
                let url = try result.get(); let access = url.startAccessingSecurityScopedResource()
                defer { if access { url.stopAccessingSecurityScopedResource() } }
                let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize ?? 0
                guard size <= LibraryBackup.maximumFileBytes else { throw LibraryError.invalidBackup }
                let bytes = try Data(contentsOf: url)
                if ProtectedBackup.isProtected(bytes) {
                    encryptedImport = bytes; importPassphrase = ""; self.error = nil
                } else { try prepareRestore(bytes) }
            } catch { self.error = error.localizedDescription }
        }
        .confirmationDialog("Replace the stories and recordings on this phone with this backup?", isPresented: Binding(get: { restore != nil }, set: { if !$0 { restore = nil } }), titleVisibility: .visible) {
            Button("Restore backup", role: .destructive) {
                guard let data = restore else { return }
                do { try store.restoreBackup(data) } catch { self.error = error.localizedDescription }
                restore = nil
            }
        }
    }

    private var words: [String] { store.family.hints.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty } }
    private func prepareRestore(_ bytes: Data) throws {
        guard bytes.count <= LibraryBackup.maximumFileBytes,
              let backup = try? JSONDecoder.iso.decode(LibraryBackup.self, from: bytes) else { throw LibraryError.invalidBackup }
        try backup.validate(); restore = backup
    }
    private func backup(passphrase: String?) {
        do {
            let snapshot = try store.makeBackup()
            let plain = try JSONEncoder.iso.encode(snapshot)
            snapshotDate = snapshot.madeAt
            snapshotRevisions = snapshot.revisions
            processingBackup = true
            Task {
                defer { processingBackup = false; showBackupOptions = false; backupPassphrase = ""; repeatPassphrase = "" }
                do {
                    let bytes: Data
                    if let passphrase { bytes = try await Task.detached { try ProtectedBackup.seal(plain, passphrase: passphrase) }.value }
                    else { bytes = plain }
                    guard bytes.count <= LibraryBackup.maximumFileBytes else { throw LibraryError.invalidBackup }
                    exportName = passphrase == nil ? "Tell Me Again backup" : "Tell Me Again protected backup"
                    document = BackupDocument(data: bytes); exporting = true
                } catch { self.error = error.localizedDescription }
            }
        } catch { self.error = error.localizedDescription }
    }
    private func openProtected() {
        guard let bytes = encryptedImport else { return }
        let passphrase = importPassphrase
        processingBackup = true
        Task {
            defer { processingBackup = false; importPassphrase = "" }
            do {
                let plain = try await Task.detached { try ProtectedBackup.open(bytes, passphrase: passphrase) }.value
                try prepareRestore(plain)
                encryptedImport = nil
            } catch { self.error = error.localizedDescription }
        }
    }
}

struct PersonEditor: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    @State var person: Person
    @State private var year = ""
    @State private var place = ""

    var body: some View {
        Form {
            TextField("Name", text: $person.name)
            if !person.isSelf {
                Picker("Relationship", selection: $person.rel) {
                    ForEach(QuestionBank.shared.relations.filter { $0.id != "self" }) { Text($0.label).tag($0.id) }
                }
            }
            TextField("Birth year", text: $year).keyboardType(.numberPad)
                .onChange(of: year) { _, value in year = String(value.filter(\.isNumber).prefix(4)) }
            TextField("Where they grew up", text: $place)
        }
        .navigationTitle(person.name)
        .toolbar { Button("Save") {
            person.name = person.name.trimmingCharacters(in: .whitespacesAndNewlines)
            person.birthYear = Int(year); person.grewUp = place
            store.updatePerson(person); dismiss()
        }.disabled(person.name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty) }
        .onAppear { year = person.birthYear.map(String.init) ?? ""; place = person.grewUp ?? "" }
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
                section("What we hold", "Your family details, recordings, photos and written-out words stay on this phone unless you export or choose write-up. The family library is excluded from automatic device backups. Export a protected backup before changing phones.\n\nIf you turn a recording into text, that audio is sent to Cloudflare's speech-to-text service and the words come back. Then the questions, the words, names and any birth year or childhood place you supplied go to a writing model on Cloudflare, which writes them up as one story. Cloudflare processes standard inference requests without retaining the audio or words after processing, subject to its limited safety and legal exceptions. We keep no server library of family content.\n\nTo stop abuse we briefly count requests per internet address, using a scrambled version of it that is erased after the limit window. Our host, Cloudflare, handles every request and may keep standard server records for security.")
                section("Why, and your say", "Recordings of a person's voice and what they say about health, faith, family and history can be sensitive. So we only send audio anywhere after you say yes, and you can say no and still record. Say yes again or withdraw any time under Family. Only record people who know and are happy about it.")
                section("Your rights", "You can correct story text, export or restore a protected backup, delete everything and withdraw consent. Keep the backup passphrase safe; we cannot recover it. You can also ask us by email, and you can complain to your data protection authority.")
                Link("Full privacy notice", destination: URL(string: "https://tellagain.app/ios-privacy")!)
                section("Account", "Your email is used to sign in and is counted among verified accounts. The account is separate from this phone’s family library. Sign out or delete your account in Family. Deleting the account does not delete recordings or books from your phone.")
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
