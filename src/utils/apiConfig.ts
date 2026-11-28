/**
 * Cross-Platform API Base URL Configuration & apiFetch Utility
 *
 * Reads the production backend origin injected at build time by `vite.config.ts`
 * (`__APP_PRODUCTION_URL__`, sourced from `process.env.APP_URL || process.env.VITE_APP_URL`).
 *
 * Ensures all API and downloadable-asset network requests target the live backend host
 * consistently across Android, iOS, Windows, and Web environments:
 *  - Android WebView (`file://`, `https://appassets.androidplatform.net`, Capacitor) -> __APP_PRODUCTION_URL__
 *  - iOS WKWebView (`capacitor://`, `ionic://`, `app://`, `webkit.messageHandlers`) -> __APP_PRODUCTION_URL__
 *  - Windows Desktop (`tauri://`, `ms-appx-web://`, WebView2, Electron, `file://`) -> __APP_PRODUCTION_URL__
 *  - Web (Live HTTPS host & Production PWA) -> __APP_PRODUCTION_URL__ (or active HTTPS preview host when on dev preview)
 *
 * Never mutates read-only `window.fetch` (safe in sandboxed iframes & strict WebViews)
 * and rewrites any accidental localhost URLs in native/production environments to __APP_PRODUCTION_URL__.
 */

declare const __APP_PRODUCTION_URL__: string | undefined;

const FALLBACK_PRODUCTION_APP_URL =
  'https://ais-pre-r7tdws3aisr6uosq6lza7m-370699773036.asia-northeast1.run.app';

function isDisallowedLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '[::1]' ||
    h.endsWith('.local')
  );
}

function sanitizeProductionUrl(raw?: string | null): string {
  const candidate = String(raw || '').trim().replace(/\/+$/, '');
  if (!candidate) return FALLBACK_PRODUCTION_APP_URL;
  try {
    const parsed = new URL(candidate);
    if (isDisallowedLocalHost(parsed.hostname) || parsed.protocol !== 'https:') {
      return FALLBACK_PRODUCTION_APP_URL;
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return FALLBACK_PRODUCTION_APP_URL;
  }
}

/**
 * Injected at build time by vite.config.ts via `define.__APP_PRODUCTION_URL__`.
 * Guaranteed to be a valid HTTPS production origin (never a localhost address).
 */
export const PRODUCTION_APP_URL: string = sanitizeProductionUrl(
  typeof __APP_PRODUCTION_URL__ !== 'undefined'
    ? __APP_PRODUCTION_URL__
    : (import.meta as unknown as { env?: Record<string, string | undefined> })?.env?.VITE_APP_URL
);

/**
 * Explicit accessor returning the Vite-injected `__APP_PRODUCTION_URL__` constant.
 */
export function getProductionAppUrl(): string {
  return PRODUCTION_APP_URL;
}

/**
 * Detects whether the app is executing inside a bundled native/desktop shell
 * across Android WebView, iOS WKWebView, Capacitor/Ionic, or Windows WebView2/Electron/Tauri,
 * where relative `/api/...` paths must target the live HTTPS backend host (`__APP_PRODUCTION_URL__`).
 */
export function isBundledNativeWebViewOrigin(): boolean {
  if (typeof window === 'undefined') return false;

  const protocol = (window.location.protocol || '').toLowerCase();
  if (
    protocol === 'file:' ||
    protocol === 'capacitor:' ||
    protocol === 'ionic:' ||
    protocol === 'app:' ||
    protocol === 'tauri:' ||
    protocol === 'ms-appx:' ||
    protocol === 'ms-appx-web:' ||
    protocol === 'about:' ||
    protocol === 'chrome-extension:'
  ) {
    return true;
  }

  const hostname = (window.location.hostname || '').toLowerCase();
  // Android WebViewAssetLoader synthetic host
  if (hostname === 'appassets.androidplatform.net') {
    return true;
  }

  const win = window as unknown as Record<string, unknown>;
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';

  const isAndroidShell =
    /\bwv\b|SchoolMasterAndroid/i.test(ua) ||
    typeof win.SchoolMasterAndroid !== 'undefined' ||
    typeof win.SchoolMasterLessonPlanBridge !== 'undefined';

  const isIosWebView =
    typeof (win.webkit as { messageHandlers?: unknown } | undefined)?.messageHandlers !== 'undefined';

  const isWindowsDesktopShell =
    typeof win.__TAURI__ !== 'undefined' ||
    typeof win.__TAURI_INTERNALS__ !== 'undefined' ||
    typeof win.electronAPI !== 'undefined' ||
    typeof (win.chrome as { webview?: unknown } | undefined)?.webview !== 'undefined';

  const isCapacitorShell = typeof win.Capacitor !== 'undefined';

  if (
    (isAndroidShell || isIosWebView || isWindowsDesktopShell || isCapacitorShell) &&
    (isDisallowedLocalHost(hostname) || !hostname || protocol !== 'https:')
  ) {
    return true;
  }

  // In production bundles running on a local loopback wrapper (e.g. Capacitor/Windows local proxy),
  // route API traffic directly to the live backend host.
  const isProdBundle = Boolean(
    (import.meta as unknown as { env?: { PROD?: boolean } })?.env?.PROD
  );
  if (isProdBundle && (isDisallowedLocalHost(hostname) || !hostname)) {
    return true;
  }

  return false;
}

/**
 * Returns the live backend API base URL powered by `__APP_PRODUCTION_URL__`:
 * - Android, iOS, Windows shells, SSR, and production loopback hosts -> `PRODUCTION_APP_URL`
 * - Web running on the production host -> `PRODUCTION_APP_URL`
 * - Web running on an active HTTPS preview host (e.g. ais-dev-*.run.app) -> active HTTPS origin
 *   so same-origin requests reach the live preview Express server cleanly without CORS issues.
 */
export function getApiBaseUrl(): string {
  if (typeof window === 'undefined') return PRODUCTION_APP_URL;

  if (isBundledNativeWebViewOrigin()) {
    return PRODUCTION_APP_URL;
  }

  const currentOrigin = (window.location.origin || '').replace(/\/+$/, '');
  if (!currentOrigin || currentOrigin === 'null') {
    return PRODUCTION_APP_URL;
  }

  if (currentOrigin === PRODUCTION_APP_URL) {
    return PRODUCTION_APP_URL;
  }

  // If running on a live HTTPS preview/staging web host (like ais-dev-*.run.app),
  // keep requests bound to that live HTTPS backend host.
  if (window.location.protocol === 'https:' && !isDisallowedLocalHost(window.location.hostname)) {
    return currentOrigin;
  }

  // Local Vite dev server fallback (only during local `npm run dev` on non-native browser)
  const isDevServer = Boolean(
    (import.meta as unknown as { env?: { DEV?: boolean } })?.env?.DEV
  );
  if (isDevServer) {
    return currentOrigin;
  }

  return PRODUCTION_APP_URL;
}

/**
 * Resolves a relative API or downloadable asset path (e.g. '/api/health', '/SchoolMaster-release.apk')
 * into a fully-qualified live backend URL backed by `__APP_PRODUCTION_URL__`.
 * Also rewrites any accidental localhost/127.0.0.1 URLs to `__APP_PRODUCTION_URL__` in
 * Android, iOS, Windows, and production Web environments.
 */
export function resolveApiUrl(pathOrUrl: string): string {
  const trimmed = String(pathOrUrl || '').trim();
  const base = getApiBaseUrl();

  if (!trimmed) return base || PRODUCTION_APP_URL;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (isDisallowedLocalHost(parsed.hostname)) {
        const isDevServer = Boolean(
          (import.meta as unknown as { env?: { DEV?: boolean } })?.env?.DEV
        );
        if (isBundledNativeWebViewOrigin() || !isDevServer) {
          return `${PRODUCTION_APP_URL}${parsed.pathname}${parsed.search}${parsed.hash}`;
        }
      }
    } catch {
      // fall through to return trimmed
    }
    return trimmed;
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  return `${base || PRODUCTION_APP_URL}${normalizedPath}`;
}

/**
 * Resolves a static public asset path (e.g. 'version_history.json') so it works across
 * Web, Android `file:///android_asset/www/`, iOS WKWebView, and Windows packaged shells.
 * When `preferLiveHost` is true, targets `__APP_PRODUCTION_URL__` directly.
 */
export function resolveStaticAssetUrl(assetPath: string, preferLiveHost = false): string {
  const clean = String(assetPath || '').replace(/^\/+/, '');
  if (preferLiveHost) {
    return `${PRODUCTION_APP_URL}/${clean}`;
  }
  return `./${clean}`;
}

/**
 * Canonical cross-platform API fetch wrapper backed by Vite-injected `__APP_PRODUCTION_URL__`.
 * Calls native `globalThis.fetch` without mutating read-only `window.fetch`.
 */
export function apiFetch(pathOrUrl: string, init?: RequestInit): Promise<Response> {
  return globalThis.fetch(resolveApiUrl(pathOrUrl), init);
}

/**
 * Safe compatibility export (no-op): all API calls invoke `apiFetch()` directly,
 * avoiding assignment to read-only `window.fetch` getter properties in strict environments.
 */
export function installGlobalApiFetchInterceptor(): void {
  // Intentionally a no-op: never mutate window.fetch (which may be a getter-only property).
}
