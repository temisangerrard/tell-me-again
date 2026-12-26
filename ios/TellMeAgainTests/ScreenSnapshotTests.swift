#if os(iOS)
import XCTest
import SwiftUI
import PDFKit
@testable import TellMeAgain

/// Render the production SwiftUI views in a real Simulator window. No fabricated HTML or externally composed screenshots.
/// Fixtures are fictional. The native UI automation service is not needed for these tests.
@MainActor final class ScreenSnapshotTests: XCTestCase {
    var window: UIWindow!
    let output = FileManager.default.temporaryDirectory.appendingPathComponent("ReviewSnapshots")

    override func setUp() async throws {
        try FileManager.default.createDirectory(at: output, withIntermediateDirectories: true)
        let scene = try XCTUnwrap(UIApplication.shared.connectedScenes.first as? UIWindowScene)
        window = UIWindow(windowScene: scene)
        window.frame = scene.coordinateSpace.bounds
        window.overrideUserInterfaceStyle = .light
        window.windowLevel = .normal + 1
    }

    override func tearDown() {
        window.isHidden = true; window.rootViewController = nil; window = nil
    }

    func snapshot<V: View>(_ name: String, _ view: V) async throws {
        let controller = UIHostingController(rootView: view.tint(Theme.accentText))
        window.rootViewController = controller
        window.makeKeyAndVisible()
        window.layoutIfNeeded()
        try await Task.sleep(for: .milliseconds(650))
        controller.view.layoutIfNeeded()
        let image = UIGraphicsImageRenderer(bounds: window.bounds).image { _ in
            window.drawHierarchy(in: window.bounds, afterScreenUpdates: true)
        }
        let data = try XCTUnwrap(image.pngData())
        XCTAssertGreaterThan(data.count, 10000, "The screen must actually render")
        try data.write(to: output.appendingPathComponent(name + ".png"))
        let attachment = XCTAttachment(image: image); attachment.name = name; attachment.lifetime = .keepAlways
        add(attachment)
        print("REVIEW_SNAPSHOT: \(output.appendingPathComponent(name + ".png").path)")
    }

    func emptyStore() -> Store {
        Store(root: FileManager.default.temporaryDirectory.appendingPathComponent("snapshot-" + UUID().uuidString))
    }

    func fixture() throws -> (Store, UUID) {
        let store = emptyStore()
        store.family.myName = "Sam"
        store.family.hints = "Onitsha, Adaeze"
        let mum = Person(name: "Mum", rel: "parent", birthYear: 1954, grewUp: "Onitsha")
        store.upsertPerson(mum)
        var iv = Interview(storyteller: mum, asker: "Sam")
        let text = "My mother painted our front door red. We ate breakfast by the window every Sunday. She always took the chair nearest the garden. I can still picture the blue cups on the table."
        let question = QuestionBank.shared.questions.first { $0.q.contains("house you grew up") }
        let answer = Answer(question: question?.q ?? "Where did you grow up?", questionID: question?.id, duration: 3, state: .saved, text: text)
        iv.answers = [answer]
        iv.story = Story(title: "The Red Door", text: text, quote: "My mother painted our front door red.", edited: true)
        store.save(iv)
        try writeCAF(seconds: 3, to: store.rawURL(answer, in: iv.id))
        _ = try AudioFiles.compress(store.rawURL(answer, in: iv.id), to: store.audioURL(answer, in: iv.id))
        try FileManager.default.removeItem(at: store.rawURL(answer, in: iv.id))
        return (store, iv.id)
    }

    func testAccountGateScreens() async throws {
        let store = Store(root: FileManager.default.temporaryDirectory.appendingPathComponent("gated-" + UUID().uuidString),
                          account: AccountSession(vault: BlankSnapshotVault()))
        try await snapshot("19-account-gate", AccountRootView(store: store).environmentObject(store))
        window.overrideUserInterfaceStyle = .dark
        try await snapshot("20-account-gate-dark", AccountRootView(store: store).environmentObject(store))
        window.overrideUserInterfaceStyle = .light
        // A pre-account library must still render after upgrading without an account.
        store.family.myName = "Fictional tester"
        try await snapshot("21-account-gate-saved-library", AccountRootView(store: store).environmentObject(store))
    }

    func testReviewScreens() async throws {
        let empty = emptyStore()
        try await snapshot("01-stories-empty", HomeView().environmentObject(empty))
        try await snapshot("02-book-empty", HomeView(initialTab: 1).environmentObject(empty))
        try await snapshot("03-storyteller-setup", NavigationStack { NewInterviewView(path: .constant([]), mine: false) }.environmentObject(empty))
        let (store, id) = try fixture()
        try await snapshot("04-stories-library", HomeView().environmentObject(store))
        try await snapshot("05-book", HomeView(initialTab: 1).environmentObject(store))
        let data = BookPDF.render(title: "Family stories", pages: store.bookPages, root: store.root)
        let document = try XCTUnwrap(PDFDocument(data: data))
        XCTAssertEqual(document.pageCount, 2)
        try await snapshot("06-pdf-preview", NavigationStack { PDFPreview(data: data).navigationTitle("Preview") }.environmentObject(store))
        // The exact rendered inner page, also in the exported PDF.
        let page = try XCTUnwrap(document.page(at: 1))
        let pageImage = page.thumbnail(of: CGSize(width: 1190, height: 1684), for: .mediaBox)
        try XCTUnwrap(pageImage.pngData()).write(to: output.appendingPathComponent("07-pdf-story-page.png"))
        try await snapshot("08-family", HomeView(initialTab: 2).environmentObject(store))
        try await snapshot("09-person-details", NavigationStack { PersonEditor(person: store.family.people[0]) }.environmentObject(store))
        try await snapshot("10-story", HomeView(initialPath: [.story(id)]).environmentObject(store))
        try await snapshot("11-tell-your-own", TellOwnView { _, _ in }.environmentObject(store))
        try await snapshot("12-writing-consent", WriteUpConsentSheet { _ in }.environmentObject(store))
        try await snapshot("13-recording-consent", RecordingPermissionSheet { _ in }.environmentObject(store))
        try await snapshot("14-question", HomeView(initialPath: [.interview(id)]).environmentObject(store))
        var pending = try XCTUnwrap(store.interview(id))
        pending.answers[0].text = "I grew up in a nicha. " + (pending.answers[0].text ?? "")
        store.save(pending)
        store.writing[id] = .checking([NameCheck(heard: "a nicha", kind: "place", guess: "Onitsha")])
        try await snapshot("15-names-check", HomeView(initialPath: [.story(id)]).environmentObject(store))
        store.writing[id] = .working("Writing Mum's story")
        try await snapshot("16-writing-from-stories", HomeView().environmentObject(store))
        store.writing[id] = nil
        window.overrideUserInterfaceStyle = .dark
        try await snapshot("17-dark-large-text", HomeView(initialTab: 2).environmentObject(store).environment(\.dynamicTypeSize, .accessibility1))
        window.overrideUserInterfaceStyle = .light
        try await snapshot("18-rewrite-confirmation", NavigationStack { StoryView(id: id, confirmingRewrite: true) }.environmentObject(store))
        let backup = try store.makeBackup()
        let restored = emptyStore(); try restored.restoreBackup(backup)
        XCTAssertEqual(restored.interview(id)?.story?.text, store.interview(id)?.story?.text)
        XCTAssertFalse(restored.consent.canWriteUp)
    }
}

@MainActor private struct BlankSnapshotVault: AccountVault {
    func load() throws -> AccountCredential? { nil }
    func save(_ credential: AccountCredential) throws { throw AccountError.secureStorage }
    func clear() throws { }
}
#endif
