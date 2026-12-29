import SwiftUI

@main
struct OstrakaApp: App {
    @State private var store = ChatStore()
    @Environment(\.scenePhase) private var phase

    var body: some Scene {
        WindowGroup {
            Group {
                if store.screen == .ready { HomeView() } else { GateView() }
            }
            .environment(store)
            .tint(Theme.accent)
            .task { await store.open() }
            // Only looks for news while someone is looking at the app.
            .task(id: phase) { if phase == .active { await store.watch() } }
        }
    }
}
