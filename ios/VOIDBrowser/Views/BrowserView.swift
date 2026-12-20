import SwiftUI
import WebKit

struct VoidWebView: UIViewRepresentable {
    let urlString: String
    let isPrivate: Bool
    @Binding var canGoBack: Bool
    @Binding var canGoForward: Bool
    @Binding var reloadTrigger: Int
    @Binding var backTrigger: Int
    @Binding var forwardTrigger: Int
    let onNavigate: (String, String) -> Void

    func makeCoordinator() -> Coordinator { Coordinator(self) }

    func makeUIView(context: Context) -> WKWebView {
        let cfg = WKWebViewConfiguration()
        cfg.websiteDataStore = isPrivate ? .nonPersistent() : .default()
        cfg.allowsInlineMediaPlayback = true
        let wv = WKWebView(frame: .zero, configuration: cfg)
        wv.navigationDelegate = context.coordinator
        wv.allowsBackForwardNavigationGestures = true
        return wv
    }

    func updateUIView(_ wv: WKWebView, context: Context) {
        if context.coordinator.lastBack != backTrigger {
            context.coordinator.lastBack = backTrigger
            if wv.canGoBack { wv.goBack() }
        }
        if context.coordinator.lastFwd != forwardTrigger {
            context.coordinator.lastFwd = forwardTrigger
            if wv.canGoForward { wv.goForward() }
        }
        if context.coordinator.lastReload != reloadTrigger {
            context.coordinator.lastReload = reloadTrigger
            wv.reload()
        }
        if let u = URL(string: urlString), !urlString.isEmpty, context.coordinator.lastUrl != urlString {
            context.coordinator.lastUrl = urlString
            wv.load(URLRequest(url: u))
        }
    }

    final class Coordinator: NSObject, WKNavigationDelegate {
        var parent: VoidWebView
        var lastUrl = ""
        var lastBack = 0
        var lastFwd = 0
        var lastReload = 0
        init(_ parent: VoidWebView) { self.parent = parent }
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            DispatchQueue.main.async {
                self.parent.canGoBack = webView.canGoBack
                self.parent.canGoForward = webView.canGoForward
                self.parent.onNavigate(webView.url?.absoluteString ?? "", webView.title ?? "")
            }
        }
    }
}

struct VoidRootBrowserView: View {
    @EnvironmentObject var store: VoidBrowserStore
    @State private var addressInput = ""
    @State private var showTabs = false
    @State private var showLibrary = false
    @State private var showSettings = false
    @State private var showAI = false
    @State private var showProfiles = false
    @State private var canGoBack = false
    @State private var canGoForward = false
    @State private var backTrigger = 0
    @State private var forwardTrigger = 0
    @State private var reloadTrigger = 0

    var body: some View {
        VStack(spacing: 0) {
            if !store.tabBarAtBottom { addressCapsule.padding(.horizontal, 14).padding(.vertical, 8) }

            ZStack {
                if store.activeTab.url.isEmpty {
                    startPage
                } else {
                    VoidWebView(
                        urlString: store.activeTab.url,
                        isPrivate: store.activeTab.isPrivate,
                        canGoBack: $canGoBack,
                        canGoForward: $canGoForward,
                        reloadTrigger: $reloadTrigger,
                        backTrigger: $backTrigger,
                        forwardTrigger: $forwardTrigger
                    ) { url, title in
                        var t = store.activeTab
                        t.url = url; t.title = title
                        store.activeTab = t
                        store.recordHistory(url: url, title: title)
                    }
                    .id(store.activeTabID)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)

            VStack(spacing: 6) {
                if store.tabBarAtBottom { addressCapsule }
                HStack {
                    Button { backTrigger += 1 } label: { Image(systemName: "chevron.left") }.disabled(!canGoBack)
                    Spacer()
                    Button { forwardTrigger += 1 } label: { Image(systemName: "chevron.right") }.disabled(!canGoForward)
                    Spacer()
                    Button { showAI = true } label: { Image(systemName: "sparkles") }
                    Spacer()
                    Button { showLibrary = true } label: { Image(systemName: "book") }
                    Spacer()
                    Button { showTabs = true } label: { Image(systemName: "square.on.square") }
                }
                .font(.system(size: 18))
                .foregroundColor(store.activeProfile.accentColor)
                .padding(.horizontal, 22)
                .padding(.vertical, 6)
            }
            .padding(.horizontal, 14)
            .padding(.top, 8)
            .padding(.bottom, 4)
            .background(.ultraThinMaterial)
        }
        .sheet(isPresented: $showTabs) { VoidTabSwitcherSheet() }
        .sheet(isPresented: $showLibrary) { VoidLibrarySheet() }
        .sheet(isPresented: $showSettings) { VoidSettingsSheet() }
        .sheet(isPresented: $showAI) { VoidAiSheetView() }
        .sheet(isPresented: $showProfiles) { VoidProfilesSheet() }
    }

    private var addressCapsule: some View {
        HStack(spacing: 10) {
            Button { showSettings = true } label: {
                Text("AA").font(.system(size: 13, weight: .medium)).foregroundColor(.primary)
            }
            TextField("Поиск (\(store.searchEngine.rawValue)) или адрес", text: $addressInput)
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled(true)
                .keyboardType(.URL)
                .submitLabel(.go)
                .multilineTextAlignment(.center)
                .onSubmit { submitAddress() }
            Button { reloadTrigger += 1 } label: {
                Image(systemName: "arrow.clockwise").font(.system(size: 14)).foregroundColor(.primary)
            }
        }
        .padding(.horizontal, 14)
        .padding(.vertical, 10)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .onAppear { addressInput = store.activeTab.url }
    }

    private var startPage: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 20) {
                HStack {
                    Text(store.activeTab.isPrivate ? "VOID · Private" : "VOID")
                        .font(.system(size: 28, weight: .bold))
                    Spacer()
                    Button(store.activeProfile.displayName) { showProfiles = true }
                        .font(.caption.weight(.semibold))
                        .padding(.horizontal, 12).padding(.vertical, 6)
                        .background(Color(.secondarySystemBackground), in: Capsule())
                }
                Text("Favorites").font(.headline)
                LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 12), count: 4), spacing: 14) {
                    ForEach(store.quickLinks) { ql in
                        Button {
                            var t = store.activeTab; t.url = ql.url; t.title = ql.title; store.activeTab = t; addressInput = ql.url
                        } label: {
                            VStack(spacing: 6) {
                                RoundedRectangle(cornerRadius: 14, style: .continuous)
                                    .fill(Color(.secondarySystemBackground))
                                    .frame(height: 58)
                                    .overlay(Text(String(ql.title.prefix(1))).font(.title2.bold()))
                                Text(ql.title).font(.caption).lineLimit(1).foregroundColor(.primary)
                            }
                        }
                    }
                }
                if !store.history.isEmpty {
                    Text("Frequently Visited").font(.headline)
                    ForEach(store.history.prefix(5)) { item in
                        Button {
                            var t = store.activeTab; t.url = item.url; t.title = item.title; store.activeTab = t; addressInput = item.url
                        } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(item.title).font(.subheadline).lineLimit(1).foregroundColor(.primary)
                                Text(item.url).font(.caption).lineLimit(1).foregroundColor(.secondary)
                            }
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(12)
                            .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 12))
                        }
                    }
                }
            }
            .padding(20)
        }
    }

    private func submitAddress() {
        guard let url = store.resolveURL(addressInput) else { return }
        var t = store.activeTab; t.url = url.absoluteString; store.activeTab = t
        addressInput = url.absoluteString
    }
}

struct VoidTabSwitcherSheet: View {
    @EnvironmentObject var store: VoidBrowserStore
    @Environment(\.dismiss) var dismiss
    var body: some View {
        NavigationView {
            List {
                ForEach(store.tabs) { t in
                    HStack {
                        Button {
                            store.activeTabID = t.id; dismiss()
                        } label: {
                            VStack(alignment: .leading) {
                                Text(t.title.isEmpty ? (t.url.isEmpty ? "Новая вкладка" : t.url) : t.title).font(.body)
                                if t.isPrivate { Text("Private").font(.caption).foregroundColor(.secondary) }
                            }
                        }
                        Spacer()
                        Button { store.closeTab(t.id) } label: { Image(systemName: "xmark") }.foregroundColor(.secondary)
                    }
                }
            }
            .navigationTitle("Вкладки (\(store.tabs.count))")
            .toolbar {
                ToolbarItem(placement: .navigationBarLeading) { Button("+ Private") { store.openTab(isPrivate: true); dismiss() } }
                ToolbarItem(placement: .navigationBarTrailing) { Button("+ Новая") { store.openTab(); dismiss() } }
            }
        }
    }
}

struct VoidLibrarySheet: View {
    @EnvironmentObject var store: VoidBrowserStore
    @Environment(\.dismiss) var dismiss
    var body: some View {
        NavigationView {
            List {
                Section("Закладки") {
                    if store.bookmarks.isEmpty { Text("Нет закладок").foregroundColor(.secondary) }
                    ForEach(store.bookmarks) { bm in
                        Button(bm.title) { var t = store.activeTab; t.url = bm.url; store.activeTab = t; dismiss() }
                    }
                }
                Section("История") {
                    if store.history.isEmpty { Text("История пуста").foregroundColor(.secondary) }
                    ForEach(store.history.prefix(30)) { h in
                        Button(h.title) { var t = store.activeTab; t.url = h.url; store.activeTab = t; dismiss() }
                    }
                }
            }
            .navigationTitle("Библиотека")
            .toolbar { ToolbarItem(placement: .navigationBarTrailing) { Button("Готово") { dismiss() } } }
        }
    }
}

struct VoidProfilesSheet: View {
    @EnvironmentObject var store: VoidBrowserStore
    @Environment(\.dismiss) var dismiss
    var body: some View {
        NavigationView {
            List(VoidProfileID.allCases) { p in
                Button {
                    store.activeProfile = p; dismiss()
                } label: {
                    HStack {
                        Circle().fill(p.accentColor).frame(width: 14, height: 14)
                        Text(p.displayName).foregroundColor(.primary)
                        Spacer()
                        if store.activeProfile == p { Image(systemName: "checkmark").foregroundColor(p.accentColor) }
                    }
                }
            }
            .navigationTitle("Профили (11)")
        }
    }
}

struct VoidSettingsSheet: View {
    @EnvironmentObject var store: VoidBrowserStore
    @Environment(\.dismiss) var dismiss
    @State private var apiKey = ""
    var body: some View {
        NavigationView {
            Form {
                Section("Вкладки и вид") {
                    Toggle("Адресная строка снизу", isOn: $store.tabBarAtBottom)
                    Picker("Тема", selection: $store.themeChoice) {
                        Text("Система").tag(0); Text("Тёмная").tag(1); Text("Светлая").tag(2)
                    }
                    Picker("Поисковая система", selection: $store.searchEngine) {
                        ForEach(VoidSearchEngine.allCases) { e in Text(e.rawValue).tag(e) }
                    }
                }
                Section("VOID AI (Keychain)") {
                    TextField("Base URL", text: $store.aiBaseUrl)
                    TextField("Модель", text: $store.aiModel)
                    SecureField("API-ключ (хранится в Keychain)", text: $apiKey)
                    Button("Сохранить ключ") { VoidKeychain.save(account: "ai_\(store.aiProvider)", secret: apiKey); apiKey = "" }
                }
                Section("Движок") {
                    LabeledContent("Browser Engine", value: "WKWebView (WebKit)")
                    LabeledContent("Версия", value: "0.8.0-alpha.1")
                }
            }
            .navigationTitle("Настройки")
            .toolbar { ToolbarItem(placement: .navigationBarTrailing) { Button("Готово") { dismiss() } } }
        }
    }
}
