import Foundation

struct AccountUser: Codable, Equatable {
    var email: String
    var created: Double
    var owner: Bool
}

struct AccountCredential: Codable, Equatable {
    var user: AccountUser
    var token: String
    var expires: Date
    var termsVersion: String

    static let currentTermsVersion = "2026-12-26.ios-account.1"

    func valid(at now: Date = Date()) -> Bool {
        expires > now && termsVersion == Self.currentTermsVersion && Self.validToken(token)
    }

    static func validToken(_ token: String) -> Bool {
        token.utf8.count == 97 && token.range(of: "^[a-f0-9]{32}\\.[a-f0-9]{64}$", options: .regularExpression) != nil
    }
}

enum AccountError: LocalizedError, Equatable {
    case network, invalidSession, badReply, consentRequired, invalidEmail, invalidCode, secureStorage
    case server(String)

    var errorDescription: String? {
        switch self {
        case .network: return "Connect to the internet and try again."
        case .invalidSession: return "Sign in again."
        case .badReply: return "We couldn’t complete that request. Try again."
        case .consentRequired: return "Accept the terms of use and privacy notice to continue."
        case .invalidEmail: return "Enter a valid email address."
        case .invalidCode: return "Enter the six-digit code."
        case .secureStorage: return "Your phone couldn’t save or remove your sign-in securely. Try again."
        case .server(let message): return message
        }
    }
}

protocol AccountService {
    func sendCode(email: String) async throws
    func verify(email: String, code: String) async throws -> AccountCredential
    func currentUser(token: String) async throws -> AccountUser
    func end(token: String, delete: Bool) async throws
}

/// Uses the existing website's account endpoints, but never the shared browser cookie jar.
/// Only these requests receive a manually supplied account cookie. The writing API remains separate.
struct NativeAccountClient: AccountService {
    let session: URLSession
    private static let base = URL(string: "https://tellagain.app")!

    init(session: URLSession = APIClient().session) { self.session = session }

    struct UserReply: Decodable { var user: AccountUser }
    struct OKReply: Decodable { var ok: Bool }
    struct ErrorReply: Decodable { var error: String }

    func sendCode(email: String) async throws {
        let (data, _) = try await request("api/auth/start", body: ["email": email, "mode": "continue"])
        try requireOK(data)
    }

    func verify(email: String, code: String) async throws -> AccountCredential {
        let (data, response) = try await request("api/auth/verify", body: ["email": email, "code": code, "mode": "continue"])
        guard let user = (try? JSONDecoder().decode(UserReply.self, from: data))?.user,
              user.email.lowercased() == email.lowercased(),
              let credential = Self.credential(user: user, response: response) else {
            throw AccountError.badReply
        }
        return credential
    }

    func currentUser(token: String) async throws -> AccountUser {
        let (data, _) = try await request("api/me", token: token)
        guard let user = (try? JSONDecoder().decode(UserReply.self, from: data))?.user else { throw AccountError.badReply }
        return user
    }

    func end(token: String, delete: Bool) async throws {
        let (data, _) = try await request(delete ? "api/account/delete" : "api/auth/logout", body: [:], token: token)
        try requireOK(data)
    }

    private func requireOK(_ data: Data) throws {
        guard (try? JSONDecoder().decode(OKReply.self, from: data))?.ok == true else { throw AccountError.badReply }
    }

    static func credential(user: AccountUser, response: HTTPURLResponse, now: Date = Date()) -> AccountCredential? {
        // Accept only the secure cookie issued by the existing account server, not another host or a loose header.
        guard response.url?.scheme == "https", response.url?.host == base.host,
              let header = response.value(forHTTPHeaderField: "Set-Cookie") else { return nil }
        let cookies = HTTPCookie.cookies(withResponseHeaderFields: ["Set-Cookie": header], for: base)
        guard let cookie = cookies.first(where: { $0.name == "tma_s" && $0.domain == base.host && $0.path == "/" && $0.isSecure && $0.isHTTPOnly }),
              AccountCredential.validToken(cookie.value) else { return nil }
        // Backend session lifespan is 30 days. Respect a shorter lifetime if specified.
        let expires = min(cookie.expiresDate ?? now.addingTimeInterval(30 * 86400), now.addingTimeInterval(30 * 86400))
        guard expires > now else { return nil }
        return AccountCredential(user: user, token: cookie.value, expires: expires, termsVersion: AccountCredential.currentTermsVersion)
    }

    private func request(_ path: String, body: [String: String]? = nil, token: String? = nil) async throws -> (Data, HTTPURLResponse) {
        var request = URLRequest(url: Self.base.appendingPathComponent(path))
        request.timeoutInterval = 20
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.httpShouldHandleCookies = false
        if let body {
            request.httpMethod = "POST"
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(body)
        }
        if let token {
            guard AccountCredential.validToken(token) else { throw AccountError.invalidSession }
            request.setValue("tma_s=" + token, forHTTPHeaderField: "Cookie")
        }
        let result: (Data, URLResponse)
        do { result = try await session.data(for: request) }
        catch is URLError { throw AccountError.network }
        guard let response = result.1 as? HTTPURLResponse,
              response.url?.scheme == "https", response.url?.host == Self.base.host,
              response.url?.path == request.url?.path else { throw AccountError.badReply }
        if response.statusCode == 401 { throw AccountError.invalidSession }
        guard (200..<300).contains(response.statusCode) else {
            if response.statusCode >= 500 && response.statusCode != 502 { throw AccountError.network }
            if let message = (try? JSONDecoder().decode(ErrorReply.self, from: result.0))?.error {
                throw AccountError.server(message)
            }
            throw AccountError.badReply
        }
        return (result.0, response)
    }
}
