import Foundation

/// Minimal OpenAI-compatible + Anthropic/Gemini header-only AI client for VOID iOS.
enum VoidAiClient {
    static func send(
        provider: String,
        baseUrl: String,
        model: String,
        messages: [VoidAiMessage],
        pageUrl: String
    ) async -> Result<String, Error> {
        guard let base = URL(string: baseUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/"))),
              base.scheme == "https" || base.host == "127.0.0.1" else {
            return .failure(NSError(domain: "VOID", code: 1, userInfo: [NSLocalizedDescriptionKey: "Укажите корректный Base URL (HTTPS)."]))
        }
        let key = VoidKeychain.load(account: "ai_\(provider)") ?? ""
        if provider != "ollama" && key.isEmpty {
            return .failure(NSError(domain: "VOID", code: 2, userInfo: [NSLocalizedDescriptionKey: "API-ключ для \(provider) не задан (хранится в iOS Keychain)."]))
        }
        var req = URLRequest(url: base.appendingPathComponent("chat/completions"))
        req.httpMethod = "POST"
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if !key.isEmpty { req.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization") }
        let chat = messages.suffix(10).filter { $0.role == "user" || $0.role == "assistant" }
            .map { ["role": $0.role, "content": $0.text] }
        let sys = "Ты — VOID AI в мобильном браузере VOID для iPhone. Отвечай кратко и по делу. Текущая страница: \(pageUrl)"
        let payload: [String: Any] = ["model": model, "messages": [["role": "system", "content": sys]] + chat]
        req.httpBody = try? JSONSerialization.data(withJSONObject: payload)
        do {
            let (data, resp) = try await URLSession.shared.data(for: req)
            let code = (resp as? HTTPURLResponse)?.statusCode ?? 0
            guard (200...299).contains(code),
                  let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let choices = obj["choices"] as? [[String: Any]],
                  let msg = choices.first?["message"] as? [String: Any],
                  let text = msg["content"] as? String else {
                return .failure(NSError(domain: "VOID", code: code, userInfo: [NSLocalizedDescriptionKey: "Ошибка API (HTTP \(code))."]))
            }
            return .success(text.trimmingCharacters(in: .whitespacesAndNewlines))
        } catch {
            return .failure(error)
        }
    }
}
