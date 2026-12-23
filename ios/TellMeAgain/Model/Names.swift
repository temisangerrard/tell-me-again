import Foundation

/// A word the story writer thinks speech-to-text may have mis-heard: a person, a place or a family word.
struct NameCheck: Codable, Hashable, Identifiable {
    var heard: String
    var kind: String
    var guess: String
    var doubt: Bool?
    var id: String { heard.lowercased() }

    var label: String {
        switch kind {
        case "person": return "Name"
        case "place": return "Place"
        default: return "Word"
        }
    }
}

struct NameFix: Hashable {
    var heard: String
    var to: String
}

/// The names logic shared with the web app (js/transcribe.js and js/interview-story.js).
enum Names {
    /// Names and places for the speech model, most important first, trimmed whole (never mid-name) to fit the server's 180 characters.
    static func list(family: Family, storyteller: Person?, limit: Int = 170) -> String {
        var all: [String] = family.hints.split(separator: ",").map(String.init)
        all += family.people.map(\.name)
        if let s = storyteller { all.append(s.name) }
        all.append(family.myName)
        var seen = Set<String>(), out = ""
        for raw in all {
            let x = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !x.isEmpty, seen.insert(x.lowercased()).inserted else { continue }
            let t = out.isEmpty ? x : out + ", " + x
            if t.count > limit { break }
            out = t
        }
        return out
    }

    /// The API already curates doubtful words; omit known spellings and any explicitly confident no-change item.
    static func reviewCandidates(_ items: [NameCheck], text: String, known: String) -> [NameCheck] {
        let normalize: (String) -> String = { $0.split(whereSeparator: \.isWhitespace).joined(separator: " ").lowercased().precomposedStringWithCanonicalMapping }
        let have = Set(known.split(separator: ",").map { normalize(String($0)) })
        var seen = Set<String>()
        return items.filter { item in
            let word = normalize(item.heard)
            return !word.isEmpty && !have.contains(word) && seen.insert(word).inserted &&
                context(of: item.heard, in: text) != nil && (item.doubt != false || normalize(item.guess) != word)
        }
    }

    /// Matches `heard` as a whole word or phrase, any case, any run of spaces between its words.
    static func regex(for heard: String) -> NSRegularExpression? {
        let words = heard.split(whereSeparator: \.isWhitespace).map { NSRegularExpression.escapedPattern(for: String($0)) }
        guard !words.isEmpty else { return nil }
        let pattern = "(^|[^\\p{L}\\p{N}])(" + words.joined(separator: "\\s+") + ")(?=[^\\p{L}\\p{N}]|$)"
        return try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive])
    }

    static func apply(_ fixes: [NameFix], to text: String) -> String {
        var t = text
        for f in fixes {
            guard let re = regex(for: f.heard) else { continue }
            let tmpl = "$1" + NSRegularExpression.escapedTemplate(for: f.to)
            t = re.stringByReplacingMatches(in: t, range: NSRange(t.startIndex..., in: t), withTemplate: tmpl)
        }
        return t
    }

    /// A few words either side of the first place `heard` appears, for the "Check the names" screen.
    static func context(of heard: String, in text: String, around n: Int = 40) -> (before: String, word: String, after: String)? {
        guard let re = regex(for: heard),
              let m = re.firstMatch(in: text, range: NSRange(text.startIndex..., in: text)),
              let r = Range(m.range(at: 2), in: text) else { return nil }
        let from: String.Index = text.index(r.lowerBound, offsetBy: -n, limitedBy: text.startIndex) ?? text.startIndex
        let to: String.Index = text.index(r.upperBound, offsetBy: n, limitedBy: text.endIndex) ?? text.endIndex
        var before = String(text[from..<r.lowerBound])
        var after = String(text[r.upperBound..<to])
        if from > text.startIndex, let sp = before.firstIndex(of: " ") { before = "…" + before[before.index(after: sp)...] }
        if to < text.endIndex, let sp = after.lastIndex(of: " ") { after = after[..<sp] + "…" }
        return (before, String(text[r]), after)
    }

    /// The family's names list with the corrected spellings added at the front, as the web app does.
    static func addingFixes(_ fixes: [NameFix], to hints: String) -> String {
        let have = hints.split(separator: ",").map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        let add = fixes.map(\.to).filter { to in !have.contains { $0.lowercased() == to.lowercased() } }
        var seen = Set<String>()
        let merged = (add + have).filter { seen.insert($0.lowercased()).inserted }
        return merged.joined(separator: ", ")
    }
}
