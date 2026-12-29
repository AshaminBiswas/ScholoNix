export const RTK_UI_CDN_ESM_URL =
  "https://cdn.jsdelivr.net/npm/@cloudflare/realtimekit-ui@2.2.0/dist/realtimekit-ui/realtimekit-ui.esm.js";

// Bump when public/rtk-ui/rtk-web-kit.js bundle logic changes so browsers never reuse stale disk cache
export const RTK_WEB_KIT_CACHE_BUSTER = "20261228c";

function applyLocalKitCacheBuster(src: string): string {
  if (!src.includes("rtk-web-kit.js") || src.includes("?")) {
    return src;
  }
  return `${src}?v=${RTK_WEB_KIT_CACHE_BUSTER}`;
}

export interface RtkUiBundleApi {
  registerAddons?: (addons: unknown[], meeting: unknown) => unknown;
  generateConfig?: (...args: unknown[]) => unknown;
  provideRtkDesignSystem?: (...args: unknown[]) => unknown;
  extendConfig?: (...args: unknown[]) => unknown;
  RealtimeKitVideoBackground?: {
    init: (options: Record<string, unknown>) => Promise<unknown>;
  };
  defineAll?: () => void;
}

/**
 * Builds deduplicated candidate URLs for loading Cloudflare RealtimeKit Web UI components.
 * Prioritizes the single pre-bundled ESM kit (`/rtk-ui/rtk-web-kit.js`) so the browser loads
 * all 136 web components and video background addons in one request instead of 80+ lazy chunks,
 * without triggering Expo Metro's static `import(...)` bundler error.
 */
export function buildRtkUiScriptCandidates(
  serverBaseUrl?: string,
  windowOrigin?: string,
): string[] {
  const candidates: string[] = [];
  const pushUnique = (url: string | undefined) => {
    if (url && !candidates.includes(url)) {
      candidates.push(url);
    }
  };

  const cleanBase = serverBaseUrl?.trim().replace(/\/+$/, "");
  if (cleanBase) {
    pushUnique(`${cleanBase}/rtk-ui/rtk-web-kit.js`);
    pushUnique(`${cleanBase}/api/school/comms/rtk-ui/rtk-web-kit.js`);
  }

  const cleanOrigin = windowOrigin?.trim().replace(/\/+$/, "");
  if (cleanOrigin && cleanOrigin !== "null" && cleanOrigin.startsWith("http")) {
    pushUnique(`${cleanOrigin}/rtk-ui/rtk-web-kit.js`);
    pushUnique(`${cleanOrigin}/api/school/comms/rtk-ui/rtk-web-kit.js`);
  }

  if (cleanBase) {
    pushUnique(`${cleanBase}/api/school/comms/rtk-ui/realtimekit-ui.esm.js`);
  }
  if (cleanOrigin && cleanOrigin !== "null" && cleanOrigin.startsWith("http")) {
    pushUnique(`${cleanOrigin}/api/school/comms/rtk-ui/realtimekit-ui.esm.js`);
  }

  pushUnique(RTK_UI_CDN_ESM_URL);
  return candidates;
}

let inFlightUiScriptLoad: Promise<void> | null = null;

export function resetRtkUiScriptLoadCache(): void {
  inFlightUiScriptLoad = null;
}

export function getLoadedRtkUiApi(): RtkUiBundleApi | null {
  if (typeof globalThis === "undefined") {
    return null;
  }
  const candidate = (globalThis as { __SCHOLONIX_RTK_UI__?: RtkUiBundleApi })
    .__SCHOLONIX_RTK_UI__;
  return candidate && typeof candidate === "object" ? candidate : null;
}

async function loadModuleUrlAndWaitForElement(rawSrc: string): Promise<void> {
  const src = applyLocalKitCacheBuster(rawSrc);
  await new Promise<void>((resolve, reject) => {
    const existing = Array.from(document.querySelectorAll("script[data-rtk-ui-esm]")).find(
      (node) => node.getAttribute("src") === src || node.getAttribute("data-rtk-raw-src") === rawSrc,
    );
    if (existing) {
      resolve();
      return;
    }

    const script = document.createElement("script");
    script.type = "module";
    script.crossOrigin = "anonymous";
    script.src = src;
    script.setAttribute("data-rtk-ui-esm", "1");
    script.setAttribute("data-rtk-raw-src", rawSrc);

    const detach = () => {
      script.onload = null;
      script.onerror = null;
    };

    script.onload = () => {
      detach();
      resolve();
    };
    script.onerror = () => {
      detach();
      script.remove();
      reject(new Error(`Unable to load RealtimeKit UI bundle from ${src}`));
    };
    document.head.appendChild(script);
  });

  await Promise.race([
    customElements.whenDefined("rtk-meeting"),
    new Promise<never>((_, reject) => {
      setTimeout(() => {
        reject(new Error("Timed out registering Cloudflare RealtimeKit web components."));
      }, 12_000);
    }),
  ]);
}

export async function ensureRtkMeetingCustomElementLoaded(serverBaseUrl?: string): Promise<void> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    throw new Error("Cloudflare RealtimeKit Web UI requires a browser environment.");
  }
  if (typeof customElements === "undefined") {
    throw new Error("Custom Elements API is unavailable in this browser.");
  }
  if (customElements.get("rtk-meeting")) {
    return;
  }

  if (!inFlightUiScriptLoad) {
    inFlightUiScriptLoad = (async () => {
      const candidates = buildRtkUiScriptCandidates(serverBaseUrl, window.location?.origin);
      let lastError: Error | null = null;

      for (const candidate of candidates) {
        try {
          await loadModuleUrlAndWaitForElement(candidate);
          return;
        } catch (err) {
          lastError = err instanceof Error ? err : new Error(String(err));
        }
      }

      throw lastError ?? new Error("Failed to load Cloudflare RealtimeKit Web UI.");
    })().catch((err) => {
      inFlightUiScriptLoad = null;
      throw err;
    });
  }

  return inFlightUiScriptLoad;
}

export async function loadRtkUiBundle(serverBaseUrl?: string): Promise<RtkUiBundleApi | null> {
  await ensureRtkMeetingCustomElementLoaded(serverBaseUrl);
  return getLoadedRtkUiApi();
}
