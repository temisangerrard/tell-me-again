import CoreText
import SwiftUI
import UIKit

/// The web app's tokens (css/base.css): white by default, night when the phone is dark, orange accent.
enum Theme {
    static let bg = dynamic(light: 0xFCFCFA, dark: 0x0B0B0C)
    static let surface = dynamic(light: 0xFFFFFF, dark: 0x151517)
    static let surface2 = dynamic(light: 0xF3F3F0, dark: 0x1F1F22)
    static let line = dynamic(light: 0xE5E5E0, dark: 0x2E2E31)
    static let text = dynamic(light: 0x1D1D1F, dark: 0xF4F3E8)
    static let muted = dynamic(light: 0x6E6E73, dark: 0xA0A0A6)
    static let accent = Color(hex: 0xE26B3F)
    static let onAccent = Color(hex: 0x2B1A12)
    /// Accent mixed toward the text colour, for orange words on white that still pass contrast.
    static let accentText = dynamic(light: 0x8F4A32, dark: 0xF0956F)
    static let danger = dynamic(light: 0xC0391B, dark: 0xFF9A7A)

    private static func dynamic(light: UInt32, dark: UInt32) -> Color {
        Color(UIColor { $0.userInterfaceStyle == .dark ? UIColor(hex: dark) : UIColor(hex: light) })
    }

    /// Bricolage Grotesque for headings, Fraunces for the story itself, the system font for everything else. All scale with Dynamic Type.
    static func display(_ size: CGFloat, relativeTo style: Font.TextStyle = .title) -> Font {
        .custom("BricolageGrotesque96ptExtraBold-Regular", size: size, relativeTo: style)
    }
    /// Fraunces is a variable font that defaults to its heaviest weight, so the weight is set explicitly (400), scaled for Dynamic Type.
    /// Views that use it read `dynamicTypeSize` so they redraw when the text size changes.
    static func serif(_ size: CGFloat, relativeTo style: UIFont.TextStyle = .body) -> Font {
        let wght = 0x77676874, opsz = 0x6F70737A
        let d = UIFontDescriptor(name: "Fraunces-Regular", size: size)
            .addingAttributes([UIFontDescriptor.AttributeName(rawValue: kCTFontVariationAttribute as String): [wght: 400, opsz: min(144, max(9, size))]])
        return Font(UIFontMetrics(forTextStyle: style).scaledFont(for: UIFont(descriptor: d, size: size)))
    }
    static func serifItalic(_ size: CGFloat, relativeTo style: Font.TextStyle = .body) -> Font {
        .custom("Fraunces-Italic", size: size, relativeTo: style)
    }

    static func registerFonts() {
        for name in ["BricolageGrotesque", "Fraunces", "Fraunces-Italic"] {
            guard let url = Bundle.main.url(forResource: name, withExtension: "woff2") else { continue }
            CTFontManagerRegisterFontsForURL(url as CFURL, .process, nil)
        }
    }
}

extension Color {
    init(hex: UInt32) { self.init(UIColor(hex: hex)) }
}

extension UIColor {
    convenience init(hex: UInt32) {
        self.init(red: CGFloat(hex >> 16 & 0xFF) / 255, green: CGFloat(hex >> 8 & 0xFF) / 255, blue: CGFloat(hex & 0xFF) / 255, alpha: 1)
    }
}

/// The web app's .cta: a full-width orange pill.
struct PrimaryButtonStyle: ButtonStyle {
    @Environment(\.isEnabled) private var enabled
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .foregroundStyle(Theme.onAccent)
            .frame(maxWidth: .infinity, minHeight: 56)
            .padding(.horizontal, 20)
            .background(Capsule().fill(Theme.accent))
            .opacity(enabled ? (configuration.isPressed ? 0.85 : 1) : 0.45)
            .contentShape(Capsule())
    }
}

/// The web app's .btn: quiet, outlined.
struct SecondaryButtonStyle: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .font(.body.weight(.semibold))
            .foregroundStyle(Theme.text)
            .frame(maxWidth: .infinity, minHeight: 50)
            .padding(.horizontal, 16)
            .background(Capsule().fill(configuration.isPressed ? Theme.surface2 : Theme.surface))
            .overlay(Capsule().stroke(Theme.line, lineWidth: 1.5))
            .contentShape(Capsule())
    }
}

struct Kicker: View {
    var text: String
    var body: some View {
        Text(text).font(.footnote.weight(.semibold)).foregroundStyle(Theme.accentText)
    }
}

/// A flat card, as .pick on the web.
struct Card<Content: View>: View {
    @ViewBuilder var content: Content
    var body: some View {
        content
            .padding(16)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background(RoundedRectangle(cornerRadius: 14).fill(Theme.surface))
            .overlay(RoundedRectangle(cornerRadius: 14).stroke(Theme.line, lineWidth: 1.5))
    }
}

/// A round initial in a colour of its own, for people.
struct Initial: View {
    var name: String
    var size: CGFloat = 44
    var body: some View {
        let tints: [UInt32] = [0xE26B3F, 0x3F7FE2, 0x2F9E6B, 0x9B59B6, 0xD4A017, 0xC2185B]
        let i = abs(name.unicodeScalars.reduce(0) { $0 &* 31 &+ Int($1.value) }) % tints.count
        Text(String(name.prefix(1)).uppercased())
            .font(Theme.display(size * 0.5, relativeTo: .headline))
            .foregroundStyle(.white)
            .frame(width: size, height: size)
            .background(Circle().fill(Color(hex: tints[i])))
            .accessibilityHidden(true)
    }
}

extension TimeInterval {
    /// 0:42, 12:05
    var clock: String { let s = Int(self.rounded(.down)); return String(format: "%d:%02d", s / 60, s % 60) }
}
