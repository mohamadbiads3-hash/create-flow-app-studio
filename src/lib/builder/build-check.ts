import { transform } from "sucrase";
import { findImports, isLocalSpec, packageNameOf, resolveLocalImport } from "./paths";

export type BuildIssue = { file: string; message: string; line?: number; severity: "error" | "warning" };
export type BuildResult = { ok: boolean; issues: BuildIssue[]; checkedFiles: number; durationMs: number; platform: string };

const CODE_RE = /\.(tsx?|jsx?|mjs)$/;
const BUILTIN_OK = new Set(["react", "react-dom"]);

/** Real compile pass for web projects: transpiles every TS/JSX file and verifies the import graph. */
export function checkWebProject(files: Record<string, string>): BuildResult {
  const t0 = Date.now();
  const issues: BuildIssue[] = [];
  let deps: Record<string, string> = {};
  if (!files["package.json"]) issues.push({ file: "package.json", message: "package.json is missing", severity: "error" });
  else {
    try {
      const pkg = JSON.parse(files["package.json"]);
      deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
    } catch (e) {
      issues.push({ file: "package.json", message: `Invalid JSON: ${(e as Error).message}`, severity: "error" });
    }
  }
  if (!files["index.html"]) issues.push({ file: "index.html", message: "index.html is missing", severity: "error" });
  if (!findEntry(files)) issues.push({ file: "src/main.tsx", message: "No entry file (src/main.tsx) found", severity: "error" });

  let checked = 0;
  for (const [path, code] of Object.entries(files)) {
    if (path.endsWith(".json") && path !== "package.json") {
      try { JSON.parse(code); } catch (e) { issues.push({ file: path, message: `Invalid JSON: ${(e as Error).message}`, severity: "error" }); }
      continue;
    }
    if (!CODE_RE.test(path) || /\.(test|spec)\./.test(path) || path.startsWith("vite.config") || path.endsWith(".d.ts")) continue;
    checked++;
    try {
      transform(code, { transforms: ["typescript", "jsx"], jsxRuntime: "automatic", production: true, filePath: path });
    } catch (e) {
      const err = e as Error & { loc?: { line: number } };
      issues.push({ file: path, message: err.message.split("\n")[0], line: err.loc?.line, severity: "error" });
      continue;
    }
    for (const spec of findImports(code)) {
      if (isLocalSpec(spec)) {
        if (!resolveLocalImport(files, path, spec)) issues.push({ file: path, message: `Cannot resolve import "${spec}"`, severity: "error" });
      } else if (!spec.startsWith("http")) {
        const name = packageNameOf(spec);
        if (!deps[name] && !BUILTIN_OK.has(name)) {
          issues.push({ file: path, message: `Package "${name}" is imported but not in package.json — call install_dependency`, severity: "error" });
        }
      }
    }
  }
  return { ok: !issues.some((i) => i.severity === "error"), issues, checkedFiles: checked, durationMs: Date.now() - t0, platform: "web" };
}

/** Structural validation for Android sources. The real Gradle build runs in CI. */
export function checkAndroidProject(files: Record<string, string>): BuildResult {
  const t0 = Date.now();
  const issues: BuildIssue[] = [];
  const need = ["settings.gradle.kts", "build.gradle.kts", "app/build.gradle.kts", "app/src/main/AndroidManifest.xml"];
  for (const n of need) if (!files[n]) issues.push({ file: n, message: `${n} is missing`, severity: "error" });
  let checked = 0;
  for (const [path, code] of Object.entries(files)) {
    if (path.endsWith(".kt") || path.endsWith(".kts")) {
      checked++;
      const open = (code.match(/[{(]/g) ?? []).length;
      const close = (code.match(/[})]/g) ?? []).length;
      if (open !== close) issues.push({ file: path, message: `Unbalanced brackets (${open} opening vs ${close} closing)`, severity: "error" });
      if (path.endsWith(".kt") && !/^\s*package\s+[\w.]+/m.test(code)) issues.push({ file: path, message: "Missing package declaration", severity: "error" });
    }
    if (path.endsWith(".xml")) {
      checked++;
      if (!code.trim().startsWith("<")) issues.push({ file: path, message: "Not a valid XML document", severity: "error" });
    }
  }
  if (!Object.keys(files).some((f) => f.endsWith(".kt"))) issues.push({ file: "app/src/main/java", message: "No Kotlin sources found", severity: "error" });
  return { ok: !issues.some((i) => i.severity === "error"), issues, checkedFiles: checked, durationMs: Date.now() - t0, platform: "android" };
}

export function findEntry(files: Record<string, string>) {
  return ["src/main.tsx", "src/main.ts", "src/main.jsx", "src/index.tsx", "src/main.js"].find((f) => f in files) ?? null;
}
