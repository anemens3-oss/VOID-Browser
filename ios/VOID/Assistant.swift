import SwiftUI
import Security

private enum Service: String, CaseIterable {
    case openAI = "OpenAI"
    case router = "OpenRouter"
    var model: String { self == .router ? "openrouter/free" : "gpt-4o-mini" }
    var endpoint: String { self == .router ? "https://openrouter.ai/api/v1/chat/completions" : "https://api.openai.com/v1/chat/completions" }
    var query: [String:Any] {
        [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:Bundle.main.bundleIdentifier ?? "space.voidbrowser.ios",kSecAttrAccount as String:rawValue]
    }
    func save(_ value:String) -> Bool {
        if value.isEmpty { return SecItemDelete(query as CFDictionary) == errSecSuccess }
        let fields:[String:Any]=[kSecValueData as String:Data(value.utf8), kSecAttrAccessible as String:kSecAttrAccessibleWhenUnlockedThisDeviceOnly]
        let code=SecItemUpdate(query as CFDictionary,fields as CFDictionary)
        if code == errSecItemNotFound {
            return SecItemAdd(query.merging(fields){_,new in new} as CFDictionary,nil) == errSecSuccess
        }
        return code == errSecSuccess
    }
    func read() -> String? {
        var params=query
        params[kSecReturnData as String]=true
        var item:CFTypeRef?
        guard SecItemCopyMatching(params as CFDictionary,&item)==errSecSuccess, let bytes=item as? Data else {return nil}
        return String(data:bytes,encoding:.utf8)
    }
}
private final class NoRedirect: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session:URLSession,task:URLSessionTask,willPerformHTTPRedirection response:HTTPURLResponse,newRequest request:URLRequest,completionHandler:@escaping (URLRequest?)->Void) {completionHandler(nil)}
}
struct Assistant: View {
    @State private var service = Service.router
    @State private var input = ""
    @State private var secret = ""
    @State private var consent = false
    @State private var answer = ""
    @State private var loading = false
    var body: some View {
        Section("Подключение") {
            Picker("Сервис",selection:$service){
                ForEach(Service.allCases,id:\.self){s in Text(s.rawValue).tag(s)}
            }.onChange(of:service){_,_ in secret="";consent=false;answer=""}
            Text(service.model).font(.caption)
            SecureField("API-ключ",text:$secret).textInputAutocapitalization(.never).autocorrectionDisabled()
            Button("Сохранить в Связке ключей"){
                let key=secret.trimmingCharacters(in:.whitespacesAndNewlines)
                guard !key.isEmpty, !key.hasPrefix("sk-or-") || service == .router else {answer="Проверь выбранный сервис";return}
                answer=service.save(key) ? "Сохранено" : "Не удалось сохранить"
                secret=""
            }.disabled(secret.isEmpty)
            Button("Удалить ключ",role:.destructive){answer=service.save("") ? "Ключ удалён" : "Ключ не найден"}
        }.disabled(loading)
        Section("Сообщение"){
            TextField("Задай вопрос",text:$input,axis:.vertical).lineLimit(2...8)
            Toggle("Разрешаю отправить введённый текст в \(service.rawValue). Действует тариф сервиса.",isOn:$consent)
            Button("Отправить"){Task{await send()}}.disabled(!consent || input.isEmpty || loading || !secret.isEmpty)
        }
        if loading {ProgressView()}
        if !answer.isEmpty {Text(answer).textSelection(.enabled)}
    }
    @MainActor private func send() async {
        guard consent,!loading,let key=service.read(),!key.hasPrefix("sk-or-") || service == .router else {answer="Проверь ключ";return}
        loading=true
        defer{loading=false;consent=false}
        do {
            var r=URLRequest(url:URL(string:service.endpoint)!)
            r.httpMethod="POST"
            r.setValue("Bearer "+key,forHTTPHeaderField:"Authorization")
            r.setValue("application/json",forHTTPHeaderField:"Content-Type")
            r.httpBody=try JSONSerialization.data(withJSONObject:["model":service.model,"messages":[["role":"user","content":input]]])
            let session=URLSession(configuration:.ephemeral,delegate:NoRedirect(),delegateQueue:nil)
            defer{session.finishTasksAndInvalidate()}
            let (bytes,response)=try await session.data(for:r)
            guard (response as? HTTPURLResponse)?.statusCode==200 else {answer="Проверь доступ к модели и лимиты.";return}
            struct Reply: Decodable {
                struct Choice: Decodable { struct Message: Decodable {let content:String};let message:Message }
                let choices:[Choice]
            }
            answer=try JSONDecoder().decode(Reply.self,from:bytes).choices.first?.message.content ?? "Пустой ответ"
        } catch { answer="Не удалось получить ответ. Проверь подключение." }
    }
}
