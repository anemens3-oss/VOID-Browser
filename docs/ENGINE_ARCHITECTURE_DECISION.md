# Windows engine architecture — provisional decision, 2026-12-17

## Verified state

VOID Windows is an Electron 45.7.0 application. `src/main.js` creates Chromium `WebContentsView` instances. The `zen` and `firefox` selections in `src/design-profiles/profiles.js` currently change interface layout and CSS; they do not activate Gecko or Firefox WebExtensions. Android uses GeckoView. The repository has no desktop Mozilla/Zen source tree or successful Windows Gecko proof of concept.

## Options

| Option | Site and extension compatibility | Build and maintenance cost | Decision |
|---|---|---|---|
| A. Gecko for every mode | Firefox behavior and signed XPI possible after a real fork; Chrome extensions and Chromium features cannot be promised | One large desktop engine fork and update pipeline | Unsuitable for claiming true Chrome compatibility. |
| B. Gecko and Chromium modes | Potentially preserves engine-specific behavior in each family | Two browser builds, profiles, security updates, installers, migration and shared-state synchronization | Target to investigate after a Gecko PoC; no dual-engine implementation yet. |
| C. Open UI components over the current Electron core | Smaller near-term change, current Chromium site behavior retained | Zen/Firefox components are coupled to Mozilla UI APIs and cannot simply run in Electron | Useful only for source study and carefully adapted interface behavior. |

The immediate release path remains the current Electron application while an **isolated Firefox/Zen fork PoC** is built and evaluated. Do not remove the working Windows browser or describe its Zen profile as Firefox-based. A production decision on B requires direct measurements and a migration design.

## PoC acceptance gate

1. Reproducible, separately branded Windows build from a pinned Mozilla/Zen source revision.
2. Own VOID window and profile, without launching an installed external Firefox.
3. Ordinary HTTPS navigation, tabs, hardware acceleration and restart persistence.
4. Signed XPI installation in the VOID profile, with uBlock Origin as the first actual compatibility check; install and enabled state survive restart.
5. Security update process, license notices and source distribution obligations documented.
6. Side-by-side memory, startup, navigation and site compatibility measurements against the current Electron build.

Only after this gate passes should data migration and multiple engine packaging be designed. Passwords and cookies must not be copied as plaintext between engines. Browser mode labels must continue to identify the actual engine.

## Source evidence

- [Zen compact mode implementation](https://github.com/zen-browser/desktop/blob/dev/src/zen/compact-mode/ZenCompactMode.mjs) uses Firefox UI objects such as `gNavToolbox`, `gURLBar`, Firefox preferences and custom Zen managers. This is a concrete reason direct insertion into the Electron DOM is not viable.
- [Zen desktop license](https://github.com/zen-browser/desktop/blob/dev/LICENSE) is MPL 2.0. Adapted files would need their notices and license obligations preserved.
- [Firefox internal UI URL documentation](https://firefox-source-docs.mozilla.org/toolkit/internal-urls.html) identifies `chrome://browser/content/browser.xhtml` as a Firefox frontend surface.
- [Firefox Extension Workshop distribution guidance](https://extensionworkshop.com/documentation/publish/self-distribution/) describes signed XPI installation. A download-only action in VOID is not equivalent to installation.
