import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  CORPORATE_SLUGS,
  DEVELOPER_SLUGS,
  STARTUP_SLUGS,
  WEBSITE_SLUGS,
  allProjects,
} from "../data/projects";
import { VISIBILITY_FILE } from "../data/visibility";

/*
 * Web admin. No password or password hash exists anywhere in this code.
 * admin-key.json (on gh-pages) holds a GitHub token encrypted with AES-GCM
 * under a key derived from the admin password (PBKDF2-SHA256). The password
 * is only "checked" by whether that decryption succeeds. The decrypted token
 * lives in memory only and is dropped on leave, refresh or 10 minutes idle.
 */

const REPO = "IS-studio-hub/muse";
const BRANCH = "gh-pages";
const KEY_FILE = "admin-key.json";
const IDLE_MS = 10 * 60 * 1000;

type KeyFile = { v: 1; iterations: number; salt: string; iv: string; ct: string };

const b64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

async function decryptToken(password: string, k: KeyFile): Promise<string> {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, [
    "deriveKey",
  ]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt: b64(k.salt), iterations: k.iterations, hash: "SHA-256" },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"],
  );
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64(k.iv) }, key, b64(k.ct));
  return new TextDecoder().decode(plain);
}

async function gh(token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`https://api.github.com/repos/${REPO}/${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
    },
  });
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}

const utf8ToB64 = (s: string) => btoa(String.fromCharCode(...new TextEncoder().encode(s)));
const b64ToUtf8 = (s: string) => new TextDecoder().decode(b64(s.replace(/\n/g, "")));

const SECTIONS: [string, readonly string[]][] = [
  ["Websites", WEBSITE_SLUGS],
  ["Startups", STARTUP_SLUGS],
  ["Corporate", CORPORATE_SLUGS],
  ["Developer", DEVELOPER_SLUGS],
];

const shell: React.CSSProperties = {
  minHeight: "100vh",
  background: "var(--color-bg)",
  color: "var(--color-text)",
  fontFamily: "var(--font-sans)",
  padding: "48px 16px 96px",
};

const btn: React.CSSProperties = {
  padding: "12px 14px",
  borderRadius: 8,
  border: "none",
  background: "var(--color-accent)",
  color: "#050505",
  fontWeight: 600,
  fontSize: 16,
  cursor: "pointer",
};

export function AdminPage() {
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    document.title = "Admin";
    const robots = document.createElement("meta");
    robots.name = "robots";
    robots.content = "noindex, nofollow";
    document.head.appendChild(robots);
    return () => robots.remove();
  }, []);

  // Forget the token after a period with no interaction.
  useEffect(() => {
    if (!token) return;
    let last = Date.now();
    const touch = () => (last = Date.now());
    const evs = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"];
    evs.forEach((e) => window.addEventListener(e, touch, { passive: true }));
    const id = window.setInterval(() => Date.now() - last > IDLE_MS && setToken(null), 5000);
    return () => {
      evs.forEach((e) => window.removeEventListener(e, touch));
      window.clearInterval(id);
    };
  }, [token]);

  return (
    <main style={shell}>
      <div style={{ maxWidth: 720, margin: "0 auto" }}>
        {token ? <Panel token={token} onLock={() => setToken(null)} /> : <Login onUnlock={setToken} />}
      </div>
    </main>
  );
}

function Login({ onUnlock }: { onUnlock: (token: string) => void }) {
  const [value, setValue] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "wrong" | "missing">("idle");

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (state === "busy" || !value) return;
    setState("busy");
    let k: KeyFile;
    try {
      const res = await fetch(`${import.meta.env.BASE_URL}${KEY_FILE}?t=${Date.now()}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      k = await res.json();
    } catch {
      setState("missing");
      return;
    }
    try {
      const token = await decryptToken(value, k);
      setValue("");
      onUnlock(token);
    } catch {
      // Slow down repeated guessing a little on top of the key-derivation cost.
      await new Promise((r) => setTimeout(r, 1200));
      setState("wrong");
    }
  };

  return (
    <form onSubmit={submit} style={{ maxWidth: 360, margin: "12vh auto 0", display: "grid", gap: 16 }}>
      <h1 style={{ fontFamily: "var(--font-display)", fontSize: 32, fontWeight: 500, margin: 0 }}>Admin</h1>
      <p style={{ margin: 0, color: "var(--color-muted)", fontSize: 15 }}>Enter the admin password.</p>
      <input
        type="password"
        autoFocus
        autoComplete="off"
        aria-label="Admin password"
        aria-invalid={state === "wrong"}
        value={value}
        onChange={(e) => {
          setValue(e.target.value);
          if (state !== "busy") setState("idle");
        }}
        style={{
          padding: "12px 14px",
          borderRadius: 8,
          border: `1px solid ${state === "wrong" ? "#ff5c5c" : "var(--color-border)"}`,
          background: "var(--color-surface)",
          color: "var(--color-text)",
          fontSize: 16,
          outline: "none",
        }}
      />
      {state === "wrong" && (
        <span role="alert" style={{ color: "#ff5c5c", fontSize: 14 }}>
          Incorrect password.
        </span>
      )}
      {state === "missing" && (
        <span role="alert" style={{ color: "#ff5c5c", fontSize: 14 }}>
          The web admin isn’t set up yet.
        </span>
      )}
      <button type="submit" disabled={state === "busy" || !value} style={{ ...btn, opacity: state === "busy" || !value ? 0.6 : 1 }}>
        {state === "busy" ? "Checking…" : "Enter"}
      </button>
      <Link to="/" style={{ color: "var(--color-muted)", fontSize: 14 }}>
        ← Back to site
      </Link>
    </form>
  );
}

function Panel({ token, onLock }: { token: string; onLock: () => void }) {
  const [hidden, setHidden] = useState<string[] | null>(null);
  const [sha, setSha] = useState<string | undefined>();
  const [status, setStatus] = useState("Loading…");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    gh(token, `contents/${VISIBILITY_FILE}?ref=${BRANCH}&t=${Date.now()}`)
      .then((d: { content: string; sha: string }) => {
        if (cancelled) return;
        const list = JSON.parse(b64ToUtf8(d.content))?.hidden;
        setHidden(Array.isArray(list) ? list : []);
        setSha(d.sha);
        setStatus("Ready");
      })
      .catch((e: Error) => {
        if (cancelled) return;
        if (e.message.startsWith("GitHub 404")) {
          setHidden([]);
          setStatus("Ready");
        } else setStatus(`Couldn’t load: ${e.message}`);
      });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const toggle = async (slug: string) => {
    if (!hidden || saving) return;
    const next = hidden.includes(slug) ? hidden.filter((s) => s !== slug) : [...hidden, slug];
    const prev = hidden;
    setHidden(next);
    setSaving(true);
    setStatus("Saving to GitHub…");
    try {
      const body = JSON.stringify({ hidden: next }, null, 2) + "\n";
      const res = await gh(token, `contents/${VISIBILITY_FILE}`, {
        method: "PUT",
        body: JSON.stringify({
          message: `Admin: ${next.includes(slug) ? "hide" : "show"} ${slug}`,
          content: utf8ToB64(body),
          branch: BRANCH,
          ...(sha ? { sha } : {}),
        }),
      });
      setSha(res.content.sha);
      setStatus("Saved — live on the site within seconds (open pages refresh on their own)");
    } catch (e) {
      setHidden(prev);
      setStatus(`Save failed: ${(e as Error).message}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8 }}>
        <h1 style={{ fontFamily: "var(--font-display)", fontSize: 32, fontWeight: 500, margin: 0, flex: 1 }}>
          Admin
        </h1>
        <button onClick={onLock} style={{ ...btn, background: "var(--color-surface)", color: "var(--color-text)" }}>
          Lock
        </button>
      </div>
      <p style={{ margin: "0 0 8px", color: "var(--color-muted)", fontSize: 14 }} role="status">
        {status}
      </p>
      {hidden &&
        SECTIONS.map(([label, slugs]) => {
          const items = slugs
            .map((s) => allProjects.find((p) => p.slug === s))
            .filter((p): p is (typeof allProjects)[number] => Boolean(p));
          return (
            <section key={label}>
              <h2
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 12,
                  letterSpacing: ".1em",
                  textTransform: "uppercase",
                  color: "var(--color-muted)",
                  margin: "28px 0 8px",
                }}
              >
                {label} · {items.filter((p) => !hidden.includes(p.slug)).length}/{items.length} visible
              </h2>
              {items.map((p) => {
                const isHidden = hidden.includes(p.slug);
                return (
                  <label
                    key={p.slug}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 12,
                      background: "var(--color-surface)",
                      border: "1px solid var(--color-border)",
                      borderRadius: 10,
                      padding: "10px 14px",
                      marginBottom: 6,
                      opacity: isHidden ? 0.55 : 1,
                      cursor: saving ? "wait" : "pointer",
                    }}
                  >
                    <span style={{ flex: 1, minWidth: 0 }}>
                      <b style={{ display: "block", fontWeight: 600, textDecoration: isHidden ? "line-through" : "none" }}>
                        {p.shortTitle || p.title}
                      </b>
                      <span style={{ color: "var(--color-muted)", fontSize: 13 }}>{isHidden ? "Hidden" : "Visible"}</span>
                    </span>
                    <input
                      type="checkbox"
                      checked={!isHidden}
                      disabled={saving}
                      onChange={() => toggle(p.slug)}
                      aria-label={`Show ${p.shortTitle || p.title}`}
                      style={{ width: 22, height: 22, accentColor: "var(--color-accent)" }}
                    />
                  </label>
                );
              })}
            </section>
          );
        })}
    </>
  );
}
