import SwiftUI
import WebKit
import Security

@main struct VoidApp: App {
    var body: some Scene { WindowGroup { Browser() } }
}

@MainActor final class Tab: NSObject, ObservableObject, Identifiable, WKNavigationDelegate, WKUIDelegate, WKDownloadDelegate {
    let id = UUID()
    let web: WKWebView
    let privateMode: Bool
    @Published var location = ""
    @Published var error = ""
    @Published var title = "Новая вкладка"
    @Published var busy = false
    var visit: ((String) -> Void)?
    init(privateMode: Bool = false) {
        self.privateMode = privateMode
        let config = WKWebViewConfiguration()
        if privateMode { config.websiteDataStore = .nonPersistent() }
        web = WKWebView(frame: .zero, configuration: config)
        super.init()
        web.navigationDelegate = self
        web.uiDelegate = self
        web.allowsBackForwardNavigationGestures = true
    }
    func open(_ input: String, engine: String) {
        let q = input.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return }
        var target = URL(string: q.contains("://") ? q : "https://" + q)
        if q.contains(" ") || !q.contains(".") {
            var c = URLComponents(string: engine)
            c?.queryItems = [URLQueryItem(name: "q", value: q)]
            target = c?.url
        }
        guard let u = target, ["https","http"].contains(u.scheme?.lowercased() ?? ""), u.host != nil, u.user == nil else {
            error = "Проверь адрес сайта"
            return
        }
        location = u.absoluteString
        web.load(URLRequest(url: u))
    }
    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        busy = true
        error = ""
    }
    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        location = webView.url?.absoluteString ?? location
    }
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        busy = false
        location = webView.url?.absoluteString ?? location
        title = webView.title ?? location
        if !privateMode { visit?(location) }
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError issue: Error) {
        busy = false
        if (issue as NSError).code != NSURLErrorCancelled { error = issue.localizedDescription }
    }
    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError issue: Error) {
        busy = false
        error = issue.localizedDescription
    }
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if navigationAction.targetFrame == nil, let scheme = navigationAction.request.url?.scheme,
           ["https","http"].contains(scheme) { webView.load(navigationAction.request) }
        return nil
    }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.shouldPerformDownload ? .download : .allow)
    }
    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        decisionHandler(response.canShowMIMEType ? .allow : .download)
    }
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) { download.delegate = self }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        busy = false
        if privateMode { error = "Для сохранения файла открой обычную вкладку"; completionHandler(nil); return }
        let name = (suggestedFilename as NSString).lastPathComponent
        completionHandler(URL.documentsDirectory.appendingPathComponent(String(UUID().uuidString.prefix(6)) + "-" + name))
    }
    func download(_ download: WKDownload, didFailWithError issue: Error, resumeData: Data?) { error = issue.localizedDescription }
    func downloadDidFinish(_ download: WKDownload) { error = "Файл сохранён в «Загрузках»" }
}

struct Page: UIViewRepresentable {
    let web: WKWebView
    func makeUIView(context: Context) -> WKWebView { web }
    func updateUIView(_ uiView: WKWebView, context: Context) {}
}

@MainActor final class Library: ObservableObject {
    @Published var tabs = [Tab]()
    @Published var selected = 0
    @Published var history = UserDefaults.standard.stringArray(forKey: "history") ?? [] {
        didSet { UserDefaults.standard.set(history, forKey:"history") }
    }
    @Published var saved = UserDefaults.standard.stringArray(forKey: "saved") ?? [] {
        didSet { UserDefaults.standard.set(saved, forKey:"saved") }
    }
    init() { add(false) }
    func add(_ secret: Bool) {
        let next = Tab(privateMode: secret)
        next.visit = { [weak self] url in
            guard let self, url.hasPrefix("https://") || url.hasPrefix("http://") else { return }
            self.history = [url] + Array(self.history.filter{$0 != url}.prefix(149))
        }
        tabs.append(next)
        selected = tabs.count - 1
    }
    func close(_ index: Int) {
        tabs[index].web.stopLoading()
        tabs.remove(at:index)
        if tabs.isEmpty { add(false) }
        else { selected = min(tabs.count-1, selected > index ? selected-1 : selected) }
    }
}

struct Browser: View {
    @StateObject private var library = Library()
    @AppStorage("appearance") var appearance = "system"
    var body: some View {
        Shell(tab: library.tabs[library.selected], library: library)
            .id(library.tabs[library.selected].id)
            .preferredColorScheme(appearance == "system" ? nil : appearance == "dark" ? .dark : .light)
    }
}
enum Panel: String, Identifiable {
    case tabs = "Вкладки", marks = "Закладки", history = "История", files = "Загрузки", settings = "Настройки", chat = "VOID AI"
    var id: String { rawValue }
}

struct Shell: View {
    @ObservedObject var tab: Tab
    @ObservedObject var library: Library
    @State private var panel: Panel?
    @FocusState private var editing: Bool
    @State private var address = ""
    @AppStorage("engine") var engine = "https://duckduckgo.com/"
    @AppStorage("appearance") var appearance = "system"
    func go(_ text: String) {
        editing = false
        panel = nil
        tab.open(text, engine: engine)
    }
    var body: some View {
        VStack(spacing: 0) {
            if tab.privateMode { Label("Приватная вкладка",systemImage:"lock.fill").font(.caption) }
            if !tab.error.isEmpty { Text(tab.error).font(.callout).padding(8) }
            if tab.location.isEmpty {
                ScrollView {
                    VStack(alignment:.leading,spacing:20) {
                        Text("VOID").tracking(6).font(.largeTitle.bold()).padding(.top,64)
                        Button { editing = true } label: { Label("Поиск или адрес",systemImage:"magnifyingglass").frame(maxWidth:.infinity,alignment:.leading).padding().background(.quaternary,in:RoundedRectangle(cornerRadius:16)) }
                        Text("Избранное").font(.headline)
                        ForEach(library.saved.isEmpty ? ["https://www.wikipedia.org","https://github.com"] : Array(library.saved.prefix(6)),id:\.self) { url in
                            Button(URL(string:url)?.host ?? url){ go(url) }.frame(minHeight:44)
                        }
                        if !tab.privateMode && !library.history.isEmpty {
                            Text("Недавние").font(.headline)
                            ForEach(library.history.prefix(4),id:\.self){ url in Button(url){go(url)}.lineLimit(1).frame(minHeight:44) }
                        }
                    }.padding(24)
                }
            } else { Page(web:tab.web) }
            if tab.busy { ProgressView().progressViewStyle(.linear) }
            VStack(spacing:0) {
                HStack {
                    TextField("Поиск или адрес",text:$address).focused($editing).keyboardType(.webSearch)
                        .autocorrectionDisabled().textInputAutocapitalization(.never).submitLabel(.go).onSubmit{go(address)}
                    Button { if editing {address = ""} else if tab.busy { tab.web.stopLoading();tab.busy=false } else {tab.web.reload()} } label:{ Image(systemName:editing || tab.busy ? "xmark" : "arrow.clockwise").frame(width:44,height:44) }
                    .accessibilityLabel(editing ? "Очистить" : tab.busy ? "Остановить" : "Обновить").disabled(!editing && tab.location.isEmpty)
                }.padding(.leading,16).background(.quaternary,in:Capsule())
                HStack {
                    Button {tab.web.goBack()} label:{Image(systemName:"chevron.left").frame(width:44,height:44)}.disabled(!tab.web.canGoBack).accessibilityLabel("Назад")
                    Spacer()
                    Button {tab.web.goForward()} label:{Image(systemName:"chevron.right").frame(width:44,height:44)}.disabled(!tab.web.canGoForward).accessibilityLabel("Вперёд")
                    Spacer()
                    Button {library.add(tab.privateMode)} label:{Image(systemName:"plus").frame(width:44,height:44)}.accessibilityLabel("Новая вкладка")
                    Spacer()
                    Button {panel = .tabs} label:{Text("\(library.tabs.count)").padding(4).overlay(RoundedRectangle(cornerRadius:5).stroke()).frame(width:44,height:44)}.accessibilityLabel("Вкладки")
                    Spacer()
                    Menu {
                        if !tab.location.isEmpty && !tab.privateMode {
                            Button(library.saved.contains(tab.location) ? "Убрать закладку":"Добавить закладку"){
                                if library.saved.contains(tab.location){library.saved.removeAll{$0==tab.location}} else {library.saved.insert(tab.location,at:0)}
                            }
                        }
                        ForEach([Panel.marks,.history,.files,.chat,.settings]) { item in Button(item.rawValue){panel=item} }
                    } label:{Image(systemName:"ellipsis").frame(width:44,height:44)}.accessibilityLabel("Меню")
                }
            }.padding(.horizontal,16).padding(.top,6).background(.bar)
        }.tint(.primary).onAppear{address=tab.location}
        .onChange(of:tab.location){_,value in if !editing {address=value}}
        .sheet(item:$panel){ item in
            NavigationStack {
                List {
                    switch item {
                    case .tabs:
                        ForEach(Array(library.tabs.enumerated()),id:\.element.id){ index,t in
                            HStack {
                                Button((t.privateMode ? "Приватная · " : "")+t.title){panel=nil;library.selected=index}.lineLimit(2)
                                Spacer()
                                Button {library.close(index)} label:{Image(systemName:"xmark").frame(width:44,height:44)}.accessibilityLabel("Закрыть вкладку")
                            }.buttonStyle(.borderless)
                        }
                        Button("Новая вкладка"){library.add(false)}
                        Button("Приватная вкладка"){library.add(true)}
                    case .history,.marks:
                        let items = item == .history ? library.history : library.saved
                        if items.isEmpty {Text("Список пуст")}
                        ForEach(items,id:\.self){url in Button(url){go(url)}}
                        if item == .history {Button("Очистить историю",role:.destructive){library.history=[]}}
                    case .settings:
                        Picker("Оформление",selection:$appearance){Text("Система").tag("system");Text("Тёмное").tag("dark");Text("Светлое").tag("light")}
                        Picker("Поиск",selection:$engine){Text("DuckDuckGo").tag("https://duckduckgo.com/");Text("Google").tag("https://www.google.com/search")}
                    case .files:
                        let files=(try? FileManager.default.contentsOfDirectory(at:URL.documentsDirectory,includingPropertiesForKeys:nil)) ?? []
                        if files.isEmpty {Text("Загрузок пока нет")}
                        ForEach(files,id:\.self){url in ShareLink(item:url){Text(url.lastPathComponent)}}
                    case .chat: Assistant()
                    }
                }.navigationTitle(item.rawValue).toolbar{Button("Готово"){panel=nil}}
            }
        }
    }
}
