import { HIDDEN_SLUGS } from "./hiddenProjects";

/**
 * Which projects are hidden. On the live site this comes from visibility.json
 * on gh-pages (edited by the admin page without a rebuild). If that file can't
 * be loaded (e.g. local dev), the build-time list in hiddenProjects.ts is used.
 */
let hidden: string[] = [...HIDDEN_SLUGS];

export const getHiddenSlugs = (): readonly string[] => hidden;

export const VISIBILITY_FILE = "visibility.json";

export async function loadVisibility(): Promise<void> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), 3000);
  try {
    const res = await fetch(`${import.meta.env.BASE_URL}${VISIBILITY_FILE}?t=${Date.now()}`, {
      cache: "no-store",
      signal: ctrl.signal,
    });
    if (!res.ok) return;
    const data: unknown = await res.json();
    const list = (data as { hidden?: unknown })?.hidden;
    if (Array.isArray(list)) hidden = list.filter((s): s is string => typeof s === "string");
  } catch {
    /* keep build-time fallback */
  } finally {
    window.clearTimeout(timer);
  }
}
