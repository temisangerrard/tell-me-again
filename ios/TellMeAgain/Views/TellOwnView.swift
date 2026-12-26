import PhotosUI
import SwiftUI

struct TellOwnView: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    var saved: (UUID, Bool) -> Void
    @State private var name = ""
    @State private var title = ""
    @State private var words = ""
    @State private var selected: PhotosPickerItem?
    @State private var photo: Data?
    @State private var loadingPhoto = false
    @State private var error: String?

    var body: some View {
        NavigationStack {
            Form {
                if store.family.myName.isEmpty { TextField("Your first name", text: $name).textContentType(.givenName) }
                Section {
                    TextField("Title", text: $title)
                    TextField("What happened?", text: $words, axis: .vertical).lineLimit(8...20)
                }
                Section {
                    if let photo, let image = UIImage(data: photo) {
                        Image(uiImage: image).resizable().scaledToFit().accessibilityLabel("Photo for this story")
                        Button("Remove photo", role: .destructive) { self.photo = nil; selected = nil }
                    }
                    PhotosPicker(selection: $selected, matching: .images) { Label(photo == nil ? "Add a photo" : "Choose another photo", systemImage: "photo") }
                    if loadingPhoto { ProgressView("Opening photo") }
                }
                if words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && photo == nil && !loadingPhoto {
                    Section {
                        Button { record() } label: { Label("Record instead", systemImage: "mic") }
                            .disabled(!store.canCreate || name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    }
                }
                if let error { Text(error).foregroundStyle(Theme.danger) }
            }
            .navigationTitle("Tell your own")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save() }
                        .disabled(!store.canCreate || loadingPhoto || name.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || (words.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty && photo == nil))
                }
            }
            .onAppear { name = store.family.myName }
            .onChange(of: selected) { _, item in
                Task {
                    loadingPhoto = true; defer { loadingPhoto = false }
                    do {
                        guard let data = try await item?.loadTransferable(type: Data.self), let image = UIImage(data: data) else { throw PhotoError.unreadable }
                        guard item == selected else { return }
                        let ratio = min(1, 2000 / max(image.size.width, image.size.height))
                        let size = CGSize(width: image.size.width * ratio, height: image.size.height * ratio)
                        photo = UIGraphicsImageRenderer(size: size).image { _ in image.draw(in: CGRect(origin: .zero, size: size)) }.jpegData(compressionQuality: 0.85)
                    } catch { self.error = "That photo couldn't be opened. Choose another photo." }
                }
            }
        }
    }

    private func save() {
        guard store.canCreate else { error = AccountError.invalidSession.localizedDescription; return }
        store.family.myName = name.trimmingCharacters(in: .whitespacesAndNewlines)
        do { let id = try store.saveOwnStory(title: title, text: words, photo: photo); saved(id, false) }
        catch { self.error = error.localizedDescription }
    }

    private func record() {
        if let id = store.startOwnInterview(myName: name) { saved(id, true) }
    }
    private enum PhotoError: Error { case unreadable }
}
