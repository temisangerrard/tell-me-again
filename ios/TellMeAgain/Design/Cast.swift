import ImageIO
import SwiftUI
import UIKit

/// The web app's cast: soft 3D clay characters rendered in Blender (tools/blender), each a short looping animation.
/// The still first frame is shown instead when the phone is set to reduce motion.
enum Cast: String, CaseIterable, Codable, Identifiable {
    case gran, mum, dad, aunty, kid
    var id: String { rawValue }

    var label: String {
        switch self {
        case .gran: return "Grandma"
        case .mum: return "Mum"
        case .dad: return "Dad"
        case .aunty: return "Aunty"
        case .kid: return "A child"
        }
    }

    /// A first guess from the relationship; the person asking can change it.
    static func suggested(for rel: String) -> Cast {
        switch rel {
        case "grandparent": return .gran
        case "parent": return .mum
        case "relative": return .aunty
        case "child": return .kid
        case "self": return .aunty
        default: return .dad
        }
    }

    private static var cache: [String: UIImage] = [:]

    func image(animated: Bool) -> UIImage? {
        let name = animated ? rawValue : rawValue + "-still"
        if let hit = Self.cache[name] { return hit }
        guard let url = Bundle.main.url(forResource: name, withExtension: "webp"),
              let src = CGImageSourceCreateWithURL(url as CFURL, nil) else { return nil }
        let count = CGImageSourceGetCount(src)
        var frames: [UIImage] = [], total = 0.0
        for i in 0..<count {
            guard let cg = CGImageSourceCreateImageAtIndex(src, i, nil) else { continue }
            frames.append(UIImage(cgImage: cg))
            let props = CGImageSourceCopyPropertiesAtIndex(src, i, nil) as? [CFString: Any]
            let webp = props?[kCGImagePropertyWebPDictionary] as? [CFString: Any]
            total += (webp?[kCGImagePropertyWebPUnclampedDelayTime] as? Double) ?? (webp?[kCGImagePropertyWebPDelayTime] as? Double) ?? 0.04
        }
        let img = frames.count > 1 ? UIImage.animatedImage(with: frames, duration: total) : frames.first
        Self.cache[name] = img
        return img
    }
}

/// A character, animated unless the phone asks for less motion. Decorative: VoiceOver skips it.
struct CastView: View {
    var cast: Cast
    var size: CGFloat
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        CastImage(image: cast.image(animated: !reduceMotion))
            .frame(width: size, height: size)
            .accessibilityHidden(true)
    }
}

private struct CastImage: UIViewRepresentable {
    var image: UIImage?
    func makeUIView(context: Context) -> UIImageView {
        let v = UIImageView()
        v.contentMode = .scaleAspectFit
        v.setContentHuggingPriority(.defaultLow, for: .horizontal)
        v.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
        v.setContentCompressionResistancePriority(.defaultLow, for: .vertical)
        return v
    }
    func updateUIView(_ v: UIImageView, context: Context) {
        if v.image !== image { v.image = image }
    }
}

/// The web app's bold colour blocks. Text on all of them is near-black, which passes contrast on each.
enum Block: CaseIterable {
    case honey, coral, sky

    var color: Color {
        switch self {
        case .honey: return Color(hex: 0xF0B232)
        case .coral: return Color(hex: 0xE26B3F)
        case .sky: return Color(hex: 0x5AA9E6)
        }
    }
    static let ink = Color(hex: 0x1D1D1F)

    static func at(_ i: Int) -> Block { allCases[((i % allCases.count) + allCases.count) % allCases.count] }

    /// Same colour for the same chapter every time.
    static func forChapter(_ id: String) -> Block {
        at(QuestionBank.shared.chapters.firstIndex { $0.id == id } ?? 0)
    }
}

extension Person {
    var cast: Cast { avatar.flatMap(Cast.init(rawValue:)) ?? .suggested(for: rel) }
}

extension Interview {
    /// The colour of the chapter the interview opened with.
    var block: Block {
        let qid = savedAnswers.first?.questionID ?? answers.first?.questionID
        let chapter = QuestionBank.shared.questions.first { $0.id == qid }?.c ?? ""
        return Block.forChapter(chapter)
    }
}
