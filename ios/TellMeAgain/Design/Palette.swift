import SwiftUI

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

