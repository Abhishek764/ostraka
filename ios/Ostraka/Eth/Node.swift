import BigInt
import Foundation

/// The node understood the request and refused it, for example because the contract reverted.
struct NodeError: Error {
    let message: String
}

extension BigUInt {
    var quantity: String { "0x" + String(self, radix: 16) }

    init(quantity: Any?) throws {
        guard let text = quantity as? String, let value = BigUInt(text.dropFirst(2), radix: 16) else {
            throw NodeError(message: "The node did not answer with a number")
        }
        self = value
    }
}

/// Talks JSON-RPC. Gives nil for a JSON null, such as the receipt of a pending transaction.
protocol Node {
    func request(_ method: String, _ params: [Any]) async throws -> Any?
}

struct HTTPNode: Node {
    let url: URL
    private static let timeout: TimeInterval = 15

    func request(_ method: String, _ params: [Any]) async throws -> Any? {
        var request = URLRequest(url: url, timeoutInterval: Self.timeout)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(
            withJSONObject: ["jsonrpc": "2.0", "id": 1, "method": method, "params": params] as [String: Any]
        )
        let (data, response) = try await URLSession.shared.data(for: request)
        guard (response as? HTTPURLResponse)?.statusCode == 200,
              let answer = try JSONSerialization.jsonObject(with: data) as? [String: Any]
        else { throw URLError(.badServerResponse) }
        if let error = answer["error"] as? [String: Any] {
            throw NodeError(message: error["message"] as? String ?? "")
        }
        return answer["result"].flatMap { $0 is NSNull ? nil : $0 }
    }
}
