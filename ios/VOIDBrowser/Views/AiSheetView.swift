import SwiftUI

/// Minimalist black-and-white VOID AI sheet for iOS.
struct VoidAiSheetView: View {
    @EnvironmentObject var store: VoidBrowserStore
    @Environment(\.dismiss) var dismiss
    @State private var input = ""
    @State private var messages: [VoidAiMessage] = []
    @State private var running = false

    var body: some View {
        NavigationView {
            VStack(spacing: 0) {
                ScrollView {
                    LazyVStack(alignment: .leading, spacing: 14) {
                        if messages.isEmpty {
                            Text("Чем помочь?")
                                .font(.title2.bold())
                                .padding(.top, 28)
                            Text("Ключ хранится в iOS Keychain. Поддерживается OpenAI-compatible API и локальные серверы.")
                                .font(.subheadline)
                                .foregroundColor(.secondary)
                        }
                        ForEach(messages) { m in
                            VStack(alignment: .leading, spacing: 4) {
                                Text(m.role == "user" ? "ВЫ" : (m.role == "error" ? "ОШИБКА" : "VOID AI"))
                                    .font(.caption2.weight(.semibold))
                                    .tracking(1.2)
                                    .foregroundColor(m.role == "error" ? .red : .secondary)
                                Text(m.text)
                                    .font(.body)
                                    .textSelection(.enabled)
                                Divider().padding(.top, 8)
                            }
                        }
                    }
                    .padding(18)
                }
                Divider()
                HStack(spacing: 8) {
                    TextField("Спросите VOID AI…", text: $input)
                        .padding(10)
                        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
                    Button {
                        send()
                    } label: {
                        Image(systemName: running ? "hourglass" : "arrow.up")
                            .font(.system(size: 16, weight: .bold))
                            .foregroundColor(Color(.systemBackground))
                            .frame(width: 38, height: 38)
                            .background(Color.primary, in: Circle())
                    }
                    .disabled(running || input.trimmingCharacters(in: .whitespaces).isEmpty)
                }
                .padding(12)
            }
            .navigationTitle("VOID AI")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .navigationBarTrailing) { Button("Закрыть") { dismiss() } } }
        }
    }

    private func send() {
        let q = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return }
        input = ""
        messages.append(VoidAiMessage(role: "user", text: q, meta: ""))
        running = true
        Task {
            let res = await VoidAiClient.send(
                provider: store.aiProvider,
                baseUrl: store.aiBaseUrl,
                model: store.aiModel,
                messages: messages,
                pageUrl: store.activeTab.url
            )
            running = false
            switch res {
            case .success(let reply):
                messages.append(VoidAiMessage(role: "assistant", text: reply, meta: store.aiModel))
            case .failure(let err):
                messages.append(VoidAiMessage(role: "error", text: err.localizedDescription, meta: ""))
            }
        }
    }
}
