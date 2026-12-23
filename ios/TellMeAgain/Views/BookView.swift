import PDFKit
import SwiftUI
import UIKit

struct BookView: View {
    @EnvironmentObject private var store: Store
    var goToStories: () -> Void
    @State private var title = ""
    @State private var preview: Data?
    @State private var pdfURL: URL?
    @State private var error: String?

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 22) {
                if store.bookPages.isEmpty {
                    Text("Your first story starts the book.").font(Theme.display(32))
                    Button("Go to Stories", action: goToStories).buttonStyle(PrimaryButtonStyle())
                } else {
                    VStack(alignment: .leading, spacing: 16) {
                        TextField("Book title", text: $title, axis: .vertical)
                            .font(Theme.display(36)).foregroundStyle(Color.black)
                            .accessibilityLabel("Book title")
                        Rectangle().fill(Theme.accent).frame(height: 4)
                        ForEach(Array(Set(store.bookPages.map(\.who))).sorted(), id: \.self) { name in
                            Text(name).font(.headline).foregroundStyle(Color.black.opacity(0.7))
                        }
                    }
                    .padding(28).frame(maxWidth: .infinity, minHeight: 260, alignment: .topLeading)
                    .background(Color(hex: 0xF5EEDF), in: RoundedRectangle(cornerRadius: 8))
                    let count = Set(store.bookPages.map(\.interviewID)).count
                    Text("\(store.bookPages.count + 1) pages · \(count) \(count == 1 ? "story" : "stories")")
                        .font(.subheadline).foregroundStyle(Theme.muted)
                    Button("Preview") { makePDF() }.buttonStyle(PrimaryButtonStyle())
                    if let pdfURL {
                        ShareLink(item: pdfURL) { Label("Save PDF", systemImage: "square.and.arrow.down") }
                            .buttonStyle(SecondaryButtonStyle())
                    }
                    if let error { Text(error).foregroundStyle(Theme.danger) }
                    ForEach(store.bookPages.filter { $0.id.hasSuffix("-0") }) { page in
                        HStack(alignment: .firstTextBaseline) {
                            VStack(alignment: .leading) {
                                Text(page.title).font(.headline)
                                Text(page.who).font(.subheadline).foregroundStyle(Theme.muted)
                            }
                            Spacer()
                            Text("\(page.number + 1)").monospacedDigit().foregroundStyle(Theme.muted)
                        }
                        Divider()
                    }
                }
            }
            .padding(20).frame(maxWidth: 620).frame(maxWidth: .infinity)
        }
        .background(Theme.bg)
        .navigationTitle("Book")
        .onAppear { title = store.family.bookTitle ?? suggestedTitle }
        .onChange(of: title) { _, _ in pdfURL = nil }
        .onChange(of: store.interviews) { _, _ in pdfURL = nil }
        .sheet(isPresented: Binding(get: { preview != nil }, set: { if !$0 { preview = nil } })) {
            NavigationStack {
                if let preview { PDFPreview(data: preview).navigationTitle("Preview")
                    .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { self.preview = nil } } }
                }
            }
        }
    }

    private var suggestedTitle: String {
        guard let name = store.family.people.first?.name, name.split(separator: " ").count > 1,
              let surname = name.split(separator: " ").last else { return "Family stories" }
        return "The \(surname) family"
    }

    private func makePDF() {
        do {
            store.family.bookTitle = title.isEmpty ? "Family stories" : title
            let data = BookPDF.render(title: store.family.bookTitle!, pages: store.bookPages, root: store.root)
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("Tell Me Again-\(UUID().uuidString).pdf")
            try data.write(to: url, options: .atomic)
            pdfURL = url; preview = data
        } catch { self.error = "The PDF couldn't be saved. Try again." }
    }
}

/// Preview and export use these exact pages. Text is kept verbatim; no invented topics or sample cover lines.
@MainActor enum BookPDF {
    static func render(title: String, pages: [BookPage], root: URL) -> Data {
        let rect = CGRect(x: 0, y: 0, width: 595, height: 842)
        return UIGraphicsPDFRenderer(bounds: rect).pdfData { context in
            context.beginPage()
            UIColor(red: 0.96, green: 0.93, blue: 0.87, alpha: 1).setFill(); context.cgContext.fill(rect)
            drawFittedTitle(title, in: CGRect(x: 54, y: 115, width: 487, height: 430), size: 42)
            draw(Array(Set(pages.map(\.who))).sorted().joined(separator: "\n"), in: CGRect(x: 54, y: 590, width: 487, height: 160), font: .systemFont(ofSize: 18))
            for page in pages {
                context.beginPage()
                UIColor.white.setFill(); context.cgContext.fill(rect)
                draw(page.who, in: CGRect(x: 54, y: 44, width: 487, height: 30), font: .systemFont(ofSize: 12, weight: .semibold))
                drawFittedTitle(page.title, in: CGRect(x: 54, y: 84, width: 487, height: 105), size: 25)
                var top: CGFloat = 202
                if let file = page.photoFile, let image = UIImage(contentsOfFile: root.appendingPathComponent("interviews/\(page.interviewID)/\(file)").path) {
                    let fit = min(487 / image.size.width, 220 / image.size.height)
                    image.draw(in: CGRect(x: 54, y: top, width: image.size.width * fit, height: image.size.height * fit))
                    top += 240
                }
                let box = CGRect(x: 54, y: top, width: 487, height: 780 - top)
                // Fit the entire exact chunk, including unusual long words and Unicode. Never silently clip text.
                var size: CGFloat = 17
                while size > 6 && height(page.text, width: box.width, size: size) > box.height { size -= 0.5 }
                draw(page.text, in: box, font: .systemFont(ofSize: size))
                draw("\(page.number + 1)", in: CGRect(x: 54, y: 802, width: 487, height: 20), font: .systemFont(ofSize: 11))
            }
        }
    }
    private static func drawFittedTitle(_ text: String, in rect: CGRect, size initial: CGFloat) {
        var size = initial
        while size > 2 && (text as NSString).boundingRect(with: CGSize(width: rect.width, height: .greatestFiniteMagnitude), options: [.usesLineFragmentOrigin, .usesFontLeading], attributes: [.font: UIFont.systemFont(ofSize: size, weight: .bold)], context: nil).height > rect.height { size -= 0.5 }
        draw(text, in: rect, font: .systemFont(ofSize: size, weight: .bold))
    }
    private static func height(_ text: String, width: CGFloat, size: CGFloat) -> CGFloat {
        (text as NSString).boundingRect(with: CGSize(width: width, height: .greatestFiniteMagnitude), options: [.usesLineFragmentOrigin, .usesFontLeading], attributes: [.font: UIFont.systemFont(ofSize: size)], context: nil).height
    }
    private static func draw(_ text: String, in rect: CGRect, font: UIFont) {
        (text as NSString).draw(with: rect, options: [.usesLineFragmentOrigin, .usesFontLeading], attributes: [.font: font, .foregroundColor: UIColor.black], context: nil)
    }
}

struct PDFPreview: UIViewRepresentable {
    let data: Data
    func makeUIView(context: Context) -> PDFView {
        let view = PDFView(); view.autoScales = true; view.displayMode = .singlePageContinuous
        view.document = PDFDocument(data: data)
        return view
    }
    func updateUIView(_ view: PDFView, context: Context) {}
}
