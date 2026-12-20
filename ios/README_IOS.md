# VOID Browser for iOS (Native Swift + SwiftUI + WKWebView)

> **Important honest limitation:** This Windows PC does **not** have macOS or Xcode installed.
> Therefore, the native iOS source code and configuration are prepared here, **but the `.ipa` has NOT been compiled, signed, installed, or submitted to TestFlight/App Store yet**.

## Engine Decision
- Uses Apple's supported **`WKWebView` (WebKit)** engine as required by App Store browser policies outside EU alternative-engine entitlements.
- Does **not** embed GeckoView or Chromium directly.
- API keys are stored strictly in **iOS Keychain** (`VoidKeychain.swift`) — never hardcoded or placed in `UserDefaults`.

## Structure
- `VOIDBrowserApp.swift` — SwiftUI entry point
- `Info.plist` — Bundle metadata, ATS for web browsing, orientations, launch screen
- `Core/VoidCore.swift` — Shared 11-profile identifiers, tabs, bookmarks, history, quick links, search engines
- `Core/VoidKeychain.swift` — Secure Keychain API-key storage
- `Core/VoidAiClient.swift` — OpenAI-compatible AI client
- `Views/BrowserView.swift` — Safari-inspired bottom capsule `WKWebView`, tab switcher, library, 11-profile picker, settings
- `Views/AiSheetView.swift` — Minimalist monochrome editorial VOID AI sheet

## Remaining Steps on macOS + Xcode
1. Open macOS with **Xcode 15+** (iOS 16+ SDK).
2. Create an **iOS App** Xcode project (`space.voidbrowser.ios`) and drag in `ios/VOIDBrowser/` (or link via Swift Package / XcodeGen `project.yml`).
3. Add an App Icon set (`1024×1024` from `src/branding/void-logo-1.png`) and `LaunchBackground` color asset (`#08080A`).
4. Set your **Apple Developer Team** under *Signing & Capabilities*.
5. Connect an iPhone via USB → select it as target → press **Run** (`Cmd+R`).
6. For **TestFlight / App Store Connect**: `Product → Archive → Distribute App → App Store Connect`.
