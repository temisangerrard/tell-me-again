import SwiftUI

@main
struct TellMeAgainApp: App {
    @StateObject private var store = Store()

    init() { Theme.registerFonts() }

    var body: some Scene {
        WindowGroup {
            HomeView()
                .environmentObject(store)
                .tint(Theme.accentText)
                .onAppear { store.recoverUnfinishedTakes() }
        }
    }
}
