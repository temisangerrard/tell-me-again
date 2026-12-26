import Foundation

/// What /api/story takes (src/story.js). With task "names" it lists the words to check instead of writing.
struct StoryRequest: Encodable, Equatable {
    var task: String?
    var who: String
    var rel: String
    var asker: String
    var roots: String
    var names: String
    var qa: [QA]

    init(interview: Interview, family: Family, task: String? = nil) {
        let s = interview.storyteller
        self.task = task
        who = s.name
        rel = s.isSelf ? "" : s.rel
        asker = s.isSelf ? "" : family.myName
        roots = String(([s.birthYear.map { "Born in \($0)." } ?? "", s.grewUp.map { "Grew up in \($0)." } ?? "", family.roots]
            .filter { !$0.isEmpty }.joined(separator: " ")).prefix(160))
        names = Names.list(family: family, storyteller: s)
        qa = interview.qa
    }
}

struct StoryReply: Decodable, Equatable {
    var title: String
    var story: String
    var quote: String?
}

enum APIError: LocalizedError, Equatable {
    case offline
    case server(String)
    case badReply

    var errorDescription: String? {
        switch self {
        case .offline: return "You're offline. The recordings are safe on this phone; try again when you're back online."
        case .server(let m): return m
        case .badReply: return "Something went wrong on our side. Please try again in a minute."
        }
    }
}

/// Sensitive content never follows an HTTP redirect. Keep network cookies and caches out of this app.
private final class NoRedirect: NSObject, URLSessionTaskDelegate, @unchecked Sendable {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
        completionHandler(nil)
    }
}

/// Talks to the live Tell Me Again API. Audio goes up for transcription and only the words come back; nothing is kept there.
struct APIClient {
    var base = URL(string: "https://tellagain.app")!
    private static let privateSession: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.httpShouldSetCookies = false
        config.httpCookieStorage = nil
        config.urlCache = nil
        config.requestCachePolicy = .reloadIgnoringLocalCacheData
        return URLSession(configuration: config, delegate: NoRedirect(), delegateQueue: nil)
    }()
    var session: URLSession = privateSession

    /// Like JavaScript's encodeURIComponent, which the server decodes with decodeURIComponent.
    static func encodeURIComponent(_ s: String) -> String {
        var allowed = CharacterSet.alphanumerics.intersection(CharacterSet(charactersIn: Unicode.Scalar(0)...Unicode.Scalar(127)))
        allowed.insert(charactersIn: "-_.!~*'()")
        return s.addingPercentEncoding(withAllowedCharacters: allowed) ?? ""
    }

    func transcribeRequest(audio: URL, contentType: String = "audio/mp4", names: String) -> URLRequest {
        var r = URLRequest(url: base.appendingPathComponent("api/transcribe"))
        r.httpMethod = "POST"
        r.timeoutInterval = 180
        r.setValue(contentType, forHTTPHeaderField: "content-type")
        // Names go in a header, never the address, so they can't end up in a URL log.
        if !names.isEmpty { r.setValue(Self.encodeURIComponent(names), forHTTPHeaderField: "x-names") }
        return r
    }

    func transcribe(audio: URL, contentType: String = "audio/mp4", names: String) async throws -> String {
        let r = transcribeRequest(audio: audio, contentType: contentType, names: names)
        let data = try await send { try await session.upload(for: r, fromFile: audio) }
        struct Reply: Decodable { var text: String? }
        guard let reply = try? JSONDecoder().decode(Reply.self, from: data) else { throw APIError.badReply }
        return (reply.text ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    }

    func storyRequest(_ body: StoryRequest) throws -> URLRequest {
        var r = URLRequest(url: base.appendingPathComponent("api/story"))
        r.httpMethod = "POST"
        r.timeoutInterval = 120
        r.setValue("application/json", forHTTPHeaderField: "content-type")
        r.httpBody = try JSONEncoder().encode(body)
        return r
    }

    func findNames(_ body: StoryRequest) async throws -> [NameCheck] {
        var b = body; b.task = "names"
        let r = try storyRequest(b)
        let data = try await send { try await session.data(for: r) }
        struct Reply: Decodable { var names: [NameCheck]? }
        guard let reply = try? JSONDecoder().decode(Reply.self, from: data) else { throw APIError.badReply }
        return reply.names ?? []
    }

    func writeStory(_ body: StoryRequest) async throws -> StoryReply {
        var b = body; b.task = nil
        let r = try storyRequest(b)
        let data = try await send { try await session.data(for: r) }
        guard let reply = try? JSONDecoder().decode(StoryReply.self, from: data) else { throw APIError.badReply }
        return reply
    }

    /// Runs a request and turns transport failures and the server's `{error}` replies into messages people can act on.
    private func send(_ op: () async throws -> (Data, URLResponse)) async throws -> Data {
        let data: Data, response: URLResponse
        do { (data, response) = try await op() }
        catch let e as URLError where [.notConnectedToInternet, .networkConnectionLost, .cannotFindHost, .cannotConnectToHost, .timedOut, .dataNotAllowed].contains(e.code) {
            throw APIError.offline
        }
        guard let http = response as? HTTPURLResponse else { throw APIError.badReply }
        if !(200..<300).contains(http.statusCode) {
            struct Err: Decodable { var error: String? }
            if let m = (try? JSONDecoder().decode(Err.self, from: data))?.error, !m.isEmpty { throw APIError.server(m) }
            throw APIError.badReply
        }
        return data
    }
}
