<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Mobile app

The Capacitor app loads the live website, so installed apps can be older than the site: check `hasPlugin` (src/lib/native.ts) and keep a fallback that works without it. App-only behaviour keys off `data-app` on `<html>` (the `VolSocApp` user agent); the website must stay as it is.

- **Back** (Android): `lib/screens.ts` says where each screen goes, `components/native/NativeBack.tsx` presses it. Anything that opens on top of a page registers with `useBackLayer`/`openLayer` (lib/layers.ts); `Sheet` already does.
- **Sub-screens** slide (lib/slide.ts). Add a new one to `isDetail` in lib/screens.ts.
- **Pull to refresh** is `router.refresh()`: state copied from server props needs `useServerState`, and things with their own downward drag need `data-no-drag`.
- **Files**: the Android web view ignores downloads, `blob:` links and `navigator.share`. Use `saveTextFile`.
- **Offline** (Android only): `public/sw.js` keeps `/offline` and its build files, nothing else. That page is stored on the phone, so it must never read the session or show anything about the reader.
- **Native plugin** `VolSocDevice`: VolSocDevicePlugin.java and ios/App/App/AppDelegate.swift. Changing it, or `capacitor-dist/`, needs a new app build.
