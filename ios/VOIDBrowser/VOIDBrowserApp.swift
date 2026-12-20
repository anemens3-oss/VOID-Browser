import SwiftUI

@main
struct VOIDBrowserApp: App {
    @StateObject private var store = VoidBrowserStore()

    var body: some Scene {
        WindowGroup {
            VoidRootBrowserView()
                .environmentObject(store)
                .preferredColorScheme(store.colorSchemeOverride)
        }
    }
}
