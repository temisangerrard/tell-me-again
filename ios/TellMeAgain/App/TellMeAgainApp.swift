import SwiftUI

@main
struct TellMeAgainApp: App {
    @StateObject private var store = Store(account: AccountSession())

    init() { Theme.registerFonts() }

    var body: some Scene {
        WindowGroup {
            AccountRootView(store: store)
                .environmentObject(store)
                .tint(Theme.accentText)
                .onAppear { store.recoverUnfinishedTakes() }
                .alert("Library", isPresented: Binding(get: { store.storageError != nil }, set: { if !$0 { store.storageError = nil } })) {
                    Button("OK") { store.storageError = nil }
                } message: { Text(store.storageError ?? "") }
        }
    }
}
