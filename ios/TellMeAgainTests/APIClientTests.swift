import Foundation
import Testing
@testable import TellMeAgain

@Suite(.serialized)
struct APIClientTests {
    let family = Family(myName: "Temi", people: [Person(name: "Mum", rel: "parent")], hints: "Ọbalende, Ngozi", roots: "Igbo; lives in London")

    func interview(_ answers: [(String, String?)]) -> Interview {
        var iv = Interview(storyteller: Person(name: "Mum", rel: "parent"), asker: "Temi")
        iv.answers = answers.map { Answer(question: $0.0, state: .saved, text: $0.1) }
        return iv
    }

    func tempAudio() throws -> URL {
        let u = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString + ".m4a")
        try Data([1, 2, 3, 4, 5]).write(to: u)
        return u
    }

    @Test func encodesNamesLikeEncodeURIComponent() {
        #expect(APIClient.encodeURIComponent("Ọbalende, Mum & Dad") == "%E1%BB%8Cbalende%2C%20Mum%20%26%20Dad")
        #expect(APIClient.encodeURIComponent("a-b_c.d!e~f*g'h(i)") == "a-b_c.d!e~f*g'h(i)")
    }

    @Test func transcribePostsAudioWithNamesHeader() async throws {
        let stub = Stub { _ in (200, json(["text": "  I was born in Enugu. ", "words": 5])) }
        let text = try await stub.client.transcribe(audio: try tempAudio(), names: "Ngozi, Enugu")
        #expect(text == "I was born in Enugu.")
        let sent = try #require(stub.sent.first)
        #expect(sent.request.url?.absoluteString == "https://tellagain.app/api/transcribe")
        #expect(sent.request.httpMethod == "POST")
        #expect(sent.request.value(forHTTPHeaderField: "content-type") == "audio/mp4")
        #expect(sent.request.value(forHTTPHeaderField: "x-names") == "Ngozi%2C%20Enugu")
        #expect(sent.request.url?.query == nil) // names never go in the address
        #expect(sent.body == Data([1, 2, 3, 4, 5]))
    }

    @Test func transcribeLeavesOutEmptyNames() throws {
        let r = APIClient().transcribeRequest(audio: URL(fileURLWithPath: "/x.m4a"), names: "")
        #expect(r.value(forHTTPHeaderField: "x-names") == nil)
    }

    @Test func serverErrorsBecomeTheirMessage() async throws {
        let stub = Stub { _ in (429, json(["error": "That's a lot of transcriptions. Try again in a little while."])) }
        await #expect(throws: APIError.server("That's a lot of transcriptions. Try again in a little while.")) {
            _ = try await stub.client.transcribe(audio: try tempAudio(), names: "")
        }
    }

    @Test func unreadableRepliesAreBadReply() async throws {
        let stub = Stub { _ in (502, Data("<html>".utf8)) }
        await #expect(throws: APIError.badReply) {
            _ = try await stub.client.writeStory(StoryRequest(interview: interview([("Q", "A")]), family: family))
        }
    }

    @Test func storyRequestMatchesTheWebBody() throws {
        let iv = interview([("Where were you born?", " In Enugu. "), ("Who chose your name?", nil), ("", "My father sang.")])
        let body = StoryRequest(interview: iv, family: family)
        #expect(body.who == "Mum")
        #expect(body.rel == "parent")
        #expect(body.asker == "Temi")
        #expect(body.roots == "Igbo; lives in London")
        #expect(body.names == "Ọbalende, Ngozi, Mum, Temi")
        #expect(body.qa == [QA(q: "Where were you born?", a: "In Enugu."), QA(q: "", a: "My father sang.")])
        let o = try JSONSerialization.jsonObject(with: JSONEncoder().encode(body)) as! [String: Any]
        #expect(o["task"] == nil)
        #expect(Set(o.keys) == ["who", "rel", "asker", "roots", "names", "qa"])
    }

    @Test func ownStoriesHaveNoAskerOrRelation() {
        var iv = interview([("Q", "A")])
        iv.storyteller = Person(name: "Temi", rel: "self")
        let body = StoryRequest(interview: iv, family: family)
        #expect(body.rel == "")
        #expect(body.asker == "")
    }

    @Test func findNamesSendsTaskNames() async throws {
        let stub = Stub { _ in (200, json(["names": [["heard": "a nicha", "kind": "place", "guess": "Onitsha"]]])) }
        let names = try await stub.client.findNames(StoryRequest(interview: interview([("Q", "I grew up in a nicha.")]), family: family))
        #expect(names == [NameCheck(heard: "a nicha", kind: "place", guess: "Onitsha")])
        let sent = try #require(stub.sent.first)
        #expect(sent.request.url?.path == "/api/story")
        let o = try JSONSerialization.jsonObject(with: sent.body) as! [String: Any]
        #expect(o["task"] as? String == "names")
    }

    @Test func writeStoryDecodesTitleStoryQuote() async throws {
        let stub = Stub { _ in (200, json(["title": "Born in Enugu", "story": "I was born in Enugu.\n\nMy father sang.", "quote": "My father sang."])) }
        let s = try await stub.client.writeStory(StoryRequest(interview: interview([("Q", "A")]), family: family))
        #expect(s == StoryReply(title: "Born in Enugu", story: "I was born in Enugu.\n\nMy father sang.", quote: "My father sang."))
        let o = try JSONSerialization.jsonObject(with: try #require(stub.sent.first).body) as! [String: Any]
        #expect(o["task"] == nil)
    }
}
