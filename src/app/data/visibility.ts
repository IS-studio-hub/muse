import { HIDDEN_SLUGS } from "./hiddenProjects";

/**
 * Which projects are hidden.
 *
 * Live site: read straight from gh-pages/visibility.json through the GitHub API,
 * so an admin change shows within seconds (no wait for a Pages rebuild). If the
 * API is unavailable or rate-limited (60 requests/hour per visitor), the copy
 * served by GitHub Pages is used instead. Local dev without either file falls
 * back to the build-time list in hiddenProjects.ts.
 */
let hidden: string[] = [...HIDDEN_SLUGS];

export const getHiddenSlugs = (): readonly string[] => hidden;

export const VISIBILITY_FILE = "visibility.json";
const API_URL = `https://api.github.com/repos/IS-studio-hub/muse/contents/${VISIBILITY_FILE}?ref=gh-pages`;
const POLL_MS = 90_000; // ~40 API calls/hour while a tab is open and visible

const parse = (data: unknown): string[] | null => {
  const list = (data as { hidden?: unknown })?.hidden;
  return Array.isArray(list) ? list.filter((s): s is string => typeof s === "string") : null;
};

async function getJson(url: string, init: RequestInit = {}): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 3000);
  try {
    const res = await fetch(url, { cache: "no-store", ...init, signal: ctrl.signal });
    if (!res.ok) throw new Error(String(res.status));
    return await res.json();
  } finally {
    window.clearTimeout(timer);
  }
}

async function fetchHidden(): Promise<string[] | null> {
  const isLive = location.hostname.endsWith("github.io");
  if (isLive) {
    try {
      const list = parse(
        await getJson(`${API_URL}&t=${Date.now()}`, { headers: { Accept: "application/vnd.github.raw+json" } }),
      );
      if (list) return list;
    } catch {
      /* fall through to the Pages copy */
    }
  }
  try {
    return parse(await getJson(`${import.meta.env.BASE_URL}${VISIBILITY_FILE}?t=${Date.now()}`));
  } catch {
    return null;
  }
}

export async function loadVisibility(): Promise<void> {
  const list = await fetchHidden();
  if (list) hidden = list;
  watchForChanges();
}

const same = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && [...a].sort().join("\n") === [...b].sort().join("\n");

/** Reload open pages when the hidden list changes, so hidden projects disappear without a manual refresh. */
function watchForChanges() {
  let busy = false;
  let last = Date.now();
  const check = async () => {
    // At most one check per 30s, so tab switching can't burn through the API limit.
    if (busy || Date.now() - last < 30_000) return;
    if (document.hidden || location.pathname.replace(/\/$/, "").endsWith("/admin")) return;
    busy = true;
    last = Date.now();
    try {
      const list = await fetchHidden();
      if (list && !same(list, hidden)) location.reload();
    } finally {
      busy = false;
    }
  };
  window.setInterval(check, POLL_MS);
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void check();
  });
}
