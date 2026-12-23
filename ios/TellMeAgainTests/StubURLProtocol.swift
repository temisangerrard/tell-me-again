import Foundation
@testable import TellMeAgain

/// A fake network for one test: answers requests from a handler and remembers what was sent.
/// Each Stub has its own session, so tests running side by side never see each other's requests.
final class Stub: @unchecked Sendable {
    struct Sent { var request: URLRequest; var body: Data }
    private let lock = NSLock()
    private var _handler: (URLRequest) -> (Int, Data)
    private var _sent: [Sent] = []
    let id = UUID().uuidString

    init(_ handler: @escaping (URLRequest) -> (Int, Data)) { _handler = handler }

    var sent: [Sent] { lock.withLock { _sent } }
    func reply(with h: @escaping (URLRequest) -> (Int, Data)) { lock.withLock { _handler = h } }

    fileprivate func handle(_ r: URLRequest, body: Data) -> (Int, Data) {
        lock.withLock { _sent.append(Sent(request: r, body: body)); return _handler }(r)
    }

    var client: APIClient {
        StubURLProtocol.register(self)
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [StubURLProtocol.self]
        cfg.httpAdditionalHeaders = ["x-stub": id]
        return APIClient(session: URLSession(configuration: cfg))
    }
}

final class StubURLProtocol: URLProtocol {
    private static let lock = NSLock()
    nonisolated(unsafe) private static var stubs: [String: Stub] = [:]
    static func register(_ s: Stub) { lock.withLock { stubs[s.id] = s } }

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }

    override func startLoading() {
        var body = request.httpBody ?? Data()
        if body.isEmpty, let s = request.httpBodyStream {
            s.open(); defer { s.close() }
            var buf = [UInt8](repeating: 0, count: 65536)
            while s.hasBytesAvailable { let n = s.read(&buf, maxLength: buf.count); if n <= 0 { break }; body.append(buf, count: n) }
        }
        let stub = Self.lock.withLock { Self.stubs[request.value(forHTTPHeaderField: "x-stub") ?? ""] }
        let (status, data) = stub?.handle(request, body: body) ?? (500, Data())
        let resp = HTTPURLResponse(url: request.url!, statusCode: status, httpVersion: "HTTP/1.1", headerFields: ["content-type": "application/json"])!
        client?.urlProtocol(self, didReceive: resp, cacheStoragePolicy: .notAllowed)
        client?.urlProtocol(self, didLoad: data)
        client?.urlProtocolDidFinishLoading(self)
    }

    override func stopLoading() {}
}

func json(_ o: Any) -> Data { try! JSONSerialization.data(withJSONObject: o) }
