import Foundation
import SwiftUI

// MARK: - VOID Mobile Profile IDs (shared 11-profile ecosystem)
enum VoidProfileID: String, CaseIterable, Identifiable, Codable {
    case chrome, firefox, edge, safari, opera, brave, vivaldi, operaGX = "opera-gx", arc, zen, void
    var id: String { rawValue }

    var displayName: String {
        switch self {
        case .chrome: return "Google Chrome"
        case .firefox: return "Mozilla Firefox"
        case .edge: return "Microsoft Edge"
        case .safari: return "Apple Safari"
        case .opera: return "Opera"
        case .brave: return "Brave"
        case .vivaldi: return "Vivaldi"
        case .operaGX: return "Opera GX"
        case .arc: return "Arc"
        case .zen: return "Zen Browser"
        case .void: return "VOID Original"
        }
    }

    var accentColor: Color {
        switch self {
        case .chrome: return Color(red: 0.10, green: 0.45, blue: 0.91)
        case .firefox: return Color(red: 0.46, green: 0.26, blue: 0.90)
        case .edge: return Color(red: 0.00, green: 0.47, blue: 0.83)
        case .safari: return Color.accentColor
        case .opera: return Color(red: 1.00, green: 0.11, blue: 0.18)
        case .brave: return Color(red: 0.98, green: 0.33, blue: 0.17)
        case .vivaldi: return Color(red: 0.94, green: 0.22, blue: 0.22)
        case .operaGX: return Color(red: 0.98, green: 0.12, blue: 0.31)
        case .arc: return Color(red: 0.78, green: 0.43, blue: 0.49)
        case .zen: return Color(red: 0.91, green: 0.36, blue: 0.29)
        case .void: return Color.primary
        }
    }
}

struct VoidTabItem: Identifiable, Codable, Equatable {
    let id: UUID
    var url: String
    var title: String
    var isPrivate: Bool
    var isPinned: Bool
    var group: String
    init(id: UUID = UUID(), url: String = "", title: String = "", isPrivate: Bool = false, isPinned: Bool = false, group: String = "") {
        self.id = id; self.url = url; self.title = title; self.isPrivate = isPrivate; self.isPinned = isPinned; self.group = group
    }
}

struct VoidBookmark: Identifiable, Codable {
    var id: String { url }
    let url: String
    var title: String
    var folder: String
}

struct VoidHistoryItem: Identifiable, Codable {
    let id: UUID
    let url: String
    var title: String
    let date: Date
}

struct VoidQuickLink: Identifiable, Codable {
    let id: UUID
    var title: String
    var url: String
}

struct VoidAiMessage: Identifiable {
    let id = UUID()
    let role: String // "user" | "assistant" | "error"
    let text: String
    let meta: String
}

enum VoidSearchEngine: String, CaseIterable, Identifiable {
    case google = "Google"
    case duckDuckGo = "DuckDuckGo"
    case bing = "Bing"
    case brave = "Brave"
    case startpage = "Startpage"
    var id: String { rawValue }

    var template: String {
        switch self {
        case .google: return "https://www.google.com/search?q="
        case .duckDuckGo: return "https://duckduckgo.com/?q="
        case .bing: return "https://www.bing.com/search?q="
        case .brave: return "https://search.brave.com/search?q="
        case .startpage: return "https://www.startpage.com/sp/search?query="
        }
    }
}

@MainActor
final class VoidBrowserStore: ObservableObject {
    @Published var tabs: [VoidTabItem] = [VoidTabItem()]
    @Published var activeTabID: UUID
    @Published var bookmarks: [VoidBookmark] = []
    @Published var history: [VoidHistoryItem] = []
    @Published var quickLinks: [VoidQuickLink] = [
        VoidQuickLink(id: UUID(), title: "YouTube", url: "https://www.youtube.com"),
        VoidQuickLink(id: UUID(), title: "GitHub", url: "https://github.com"),
        VoidQuickLink(id: UUID(), title: "Wikipedia", url: "https://www.wikipedia.org"),
        VoidQuickLink(id: UUID(), title: "Telegram", url: "https://web.telegram.org")
    ]
    @Published var activeProfile: VoidProfileID = .safari
    @Published var searchEngine: VoidSearchEngine = .google
    @Published var tabBarAtBottom: Bool = true
    @Published var themeChoice: Int = 0 // 0=system, 1=dark, 2=light
    @Published var aiProvider: String = "openai"
    @Published var aiModel: String = "gpt-4o-mini"
    @Published var aiBaseUrl: String = "https://api.openai.com/v1"

    var colorSchemeOverride: ColorScheme? {
        themeChoice == 1 ? .dark : (themeChoice == 2 ? .light : nil)
    }

    init() {
        let first = VoidTabItem()
        tabs = [first]
        activeTabID = first.id
    }

    var activeTab: VoidTabItem {
        get { tabs.first(where: { $0.id == activeTabID }) ?? tabs[0] }
        set {
            if let i = tabs.firstIndex(where: { $0.id == newValue.id }) {
                tabs[i] = newValue
            }
        }
    }

    func resolveURL(_ raw: String) -> URL? {
        let s = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !s.isEmpty else { return nil }
        if let u = URL(string: s), ["http", "https"].contains(u.scheme?.lowercased() ?? ""), u.host != nil {
            return u
        }
        if s.contains(".") && !s.contains(" "), let u = URL(string: "https://\(s)"), u.host != nil {
            return u
        }
        guard let q = s.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) else { return nil }
        return URL(string: searchEngine.template + q)
    }

    func openTab(url: String = "", isPrivate: Bool = false) {
        let t = VoidTabItem(url: url, isPrivate: isPrivate)
        tabs.append(t)
        activeTabID = t.id
    }

    func closeTab(_ id: UUID) {
        tabs.removeAll { $0.id == id }
        if tabs.isEmpty { openTab() }
        else if !tabs.contains(where: { $0.id == activeTabID }) { activeTabID = tabs.last!.id }
    }

    func recordHistory(url: String, title: String) {
        guard !activeTab.isPrivate, url.hasPrefix("http") else { return }
        history.removeAll { $0.url == url }
        history.insert(VoidHistoryItem(id: UUID(), url: url, title: title.isEmpty ? url : title, date: Date()), at: 0)
        if history.count > 500 { history = Array(history.prefix(500)) }
    }
}
