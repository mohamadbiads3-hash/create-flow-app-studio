// Path rules for project files. Every agent/file operation goes through these
// so nothing can escape the project's virtual workspace.
export const MAX_FILE_BYTES = 200_000;
export const MAX_FILES = 400;

const SAFE_SEGMENT = /^[A-Za-z0-9._@\-+()[\] ]+$/;

export function normalizeProjectPath(input: string): string {
  const raw = String(input ?? "").trim().replace(/\\/g, "/").replace(/^\.\/+/, "");
  if (!raw) throw new Error("Empty file path");
  if (raw.startsWith("/") || /^[a-zA-Z]:/.test(raw)) throw new Error(`Absolute paths are not allowed: ${input}`);
  const parts = raw.split("/").filter(Boolean);
  for (const p of parts) {
    if (p === ".." || p === ".") throw new Error(`Path traversal is not allowed: ${input}`);
    if (!SAFE_SEGMENT.test(p)) throw new Error(`Invalid characters in path: ${input}`);
  }
  const path = parts.join("/");
  if (path.length > 300) throw new Error("Path too long");
  if (/^(\.env|\.git\/|node_modules\/)/.test(path) || path.includes("/.git/")) {
    throw new Error(`Writing to ${path} is blocked`);
  }
  return path;
}

export function dirname(p: string) {
  const i = p.lastIndexOf("/");
  return i === -1 ? "" : p.slice(0, i);
}

export function joinPath(base: string, rel: string) {
  const out: string[] = base ? base.split("/") : [];
  for (const seg of rel.split("/")) {
    if (!seg || seg === ".") continue;
    if (seg === "..") out.pop();
    else out.push(seg);
  }
  return out.join("/");
}

const EXTS = ["", ".tsx", ".ts", ".jsx", ".js", ".mjs", ".css", ".json", "/index.tsx", "/index.ts", "/index.jsx", "/index.js"];

/** Resolve a relative or "@/..." import to an existing project file path, or null. */
export function resolveLocalImport(files: Record<string, string>, fromFile: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = "src/" + spec.slice(2);
  else base = joinPath(dirname(fromFile), spec);
  for (const ext of EXTS) {
    const candidate = base + ext;
    if (candidate in files) return candidate;
  }
  return null;
}

export function isLocalSpec(spec: string) {
  return spec.startsWith("./") || spec.startsWith("../") || spec.startsWith("@/") || spec.startsWith("/");
}

export function packageNameOf(spec: string) {
  if (spec.startsWith("@")) return spec.split("/").slice(0, 2).join("/");
  return spec.split("/")[0];
}

export const IMPORT_RE =
  /(?:import|export)\s+(?:type\s+)?(?:[\w*{}\s,$]+\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

export function findImports(code: string): string[] {
  const out: string[] = [];
  for (const m of code.matchAll(IMPORT_RE)) out.push(m[1] ?? m[2]);
  return out;
}
