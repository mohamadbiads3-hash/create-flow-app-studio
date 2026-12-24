import { transform } from "sucrase";
import { findEntry } from "./build-check";
import { isLocalSpec, resolveLocalImport } from "./paths";

export type CompileOutput =
  | { ok: true; html: string; moduleCount: number }
  | { ok: false; errors: { file: string; message: string; line?: number }[] };

const SPEC_RE = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(["'])([^"']+)\2/g;
const SIDE_EFFECT_CSS_RE = /^\s*import\s+["']([^"']+\.css)["'];?\s*$/gm;

function cleanVersion(range: string) {
  const m = String(range).match(/\d+(\.\d+){0,2}(-[\w.]+)?/);
  return m ? m[0] : "latest";
}

function buildImportMap(deps: Record<string, string>) {
  const reactV = cleanVersion(deps.react ?? "19.2.0");
  const domV = cleanVersion(deps["react-dom"] ?? reactV);
  const ext = "external=react,react-dom";
  const imports: Record<string, string> = {
    react: `https://esm.sh/react@${reactV}`,
    "react/": `https://esm.sh/react@${reactV}/`,
    "react/jsx-runtime": `https://esm.sh/react@${reactV}/jsx-runtime`,
    "react-dom": `https://esm.sh/react-dom@${domV}?external=react`,
    "react-dom/client": `https://esm.sh/react-dom@${domV}/client?external=react`,
  };
  const skip = /^(@types\/|typescript$|vite$|@vitejs\/|tailwindcss$|@tailwindcss\/|eslint|prettier|vitest|postcss|autoprefixer)/;
  for (const [name, range] of Object.entries(deps)) {
    if (name === "react" || name === "react-dom" || skip.test(name)) continue;
    const v = cleanVersion(range);
    imports[name] = `https://esm.sh/${name}@${v}?${ext}`;
    imports[`${name}/`] = `https://esm.sh/${name}@${v}/`;
  }
  return { imports };
}

/** Compiles a web project into an isolated, self-contained HTML document. */
export function compileWebProject(files: Record<string, string>): CompileOutput {
  const errors: { file: string; message: string; line?: number }[] = [];
  const entry = findEntry(files);
  if (!entry) return { ok: false, errors: [{ file: "src/main.tsx", message: "No entry file found" }] };

  let deps: Record<string, string> = {};
  try {
    const pkg = JSON.parse(files["package.json"] ?? "{}");
    deps = { ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) };
  } catch {
    errors.push({ file: "package.json", message: "Invalid package.json" });
  }

  const modules: Record<string, string> = {};
  const css: string[] = [];

  for (const [path, src] of Object.entries(files)) {
    if (path.endsWith(".css")) continue;
    if (path.endsWith(".json") && path.startsWith("src/")) {
      modules[path] = `export default ${src};`;
      continue;
    }
    if (!/\.(tsx?|jsx?|mjs)$/.test(path) || !path.startsWith("src/") || path.endsWith(".d.ts") || /\.(test|spec)\./.test(path)) continue;
    let code: string;
    try {
      code = transform(src, { transforms: ["typescript", "jsx"], jsxRuntime: "automatic", production: false, filePath: path }).code;
    } catch (e) {
      const err = e as Error & { loc?: { line: number } };
      errors.push({ file: path, message: err.message.split("\n")[0], line: err.loc?.line });
      continue;
    }
    code = code.replace(SIDE_EFFECT_CSS_RE, (_m, spec: string) => {
      const target = resolveLocalImport(files, path, spec);
      if (target) css.push(files[target]);
      return "";
    });
    code = code.replace(SPEC_RE, (m, pre: string, q: string, spec: string) => {
      if (!isLocalSpec(spec)) return m;
      const target = resolveLocalImport(files, path, spec);
      if (!target) {
        errors.push({ file: path, message: `Cannot resolve import "${spec}"` });
        return m;
      }
      if (target.endsWith(".css")) {
        css.push(files[target]);
        return `${pre}${q}data:text/javascript,${q}`;
      }
      return `${pre}${q}__LOCAL__/${target}${q}`;
    });
    modules[path] = code;
  }
  if (errors.length) return { ok: false, errors };

  const allCss = css.join("\n");
  const usesTailwind = /@import\s+["']tailwindcss["']|@tailwind\s/.test(allCss) || "tailwindcss" in deps;
  const title = (files["index.html"]?.match(/<title>([^<]*)<\/title>/)?.[1] ?? "Preview").replace(/</g, "");
  const json = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

  const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title}</title>
<script>
(function(){
  function send(kind, message, stack){ try{ parent.postMessage({ __aib: true, kind: kind, message: String(message).slice(0,2000), stack: stack ? String(stack).slice(0,4000) : "" }, "*"); }catch(e){} }
  window.addEventListener("error", function(e){ send("error", e.message || "Script error", e.error && e.error.stack); });
  window.addEventListener("unhandledrejection", function(e){ var r=e.reason||{}; send("error", r.message || String(r), r.stack); });
  var ce = console.error; console.error = function(){ try{ send("console", Array.prototype.map.call(arguments, function(a){ return a && a.stack ? a.stack : (typeof a === "object" ? JSON.stringify(a) : String(a)); }).join(" ")); }catch(e){} ce.apply(console, arguments); };
  window.__aibSend = send;

  var selecting=false, hoverEl=null, box=document.createElement("div");
  box.style.cssText="position:fixed;pointer-events:none;z-index:2147483647;border:2px solid #22d3ee;background:rgba(34,211,238,.12);border-radius:4px;display:none";
  function describe(el){ var parts=[]; var n=el; while(n&&n.nodeType===1&&parts.length<5&&n!==document.body){ parts.unshift(n.tagName.toLowerCase()+(n.id?"#"+n.id:"")); n=n.parentElement; } return { tag: el.tagName.toLowerCase(), text: (el.innerText||el.getAttribute("aria-label")||el.getAttribute("placeholder")||"").trim().slice(0,160), classes: String(el.className&&el.className.baseVal!==undefined?el.className.baseVal:el.className||"").slice(0,300), path: parts.join(" > ") }; }
  document.addEventListener("mouseover", function(e){ if(!selecting) return; hoverEl=e.target; var r=hoverEl.getBoundingClientRect(); if(!box.isConnected) document.body.appendChild(box); box.style.display="block"; box.style.left=r.left+"px"; box.style.top=r.top+"px"; box.style.width=r.width+"px"; box.style.height=r.height+"px"; }, true);
  document.addEventListener("click", function(e){ if(!selecting) return; e.preventDefault(); e.stopPropagation(); selecting=false; box.style.display="none"; send("selected", JSON.stringify(describe(e.target))); }, true);
  var testing=false;
  document.addEventListener("submit", function(e){ if(testing) e.preventDefault(); }, true);
  function sleep(ms){ return new Promise(function(r){ setTimeout(r, ms); }); }
  async function autotest(){
    testing=true; var clicked=0, filled=0, seen=new Set();
    var inputs=Array.prototype.slice.call(document.querySelectorAll("input:not([type=hidden]):not([type=file]):not([disabled]),textarea")).slice(0,20);
    inputs.forEach(function(i){ try{ var t=(i.type||"").toLowerCase(); var v=t==="email"?"test@example.com":t==="number"?"3":t==="date"?"2026-01-15":t==="checkbox"||t==="radio"?null:"Test"; if(v===null){ i.click(); } else { var setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i),"value").set; setter.call(i,v); i.dispatchEvent(new Event("input",{bubbles:true})); } filled++; }catch(e){} });
    for(var round=0; round<3 && clicked<30; round++){
      var els=Array.prototype.slice.call(document.querySelectorAll("button:not([disabled]),[role=button],a[href^='#'],[role=tab],summary"));
      for(var k=0;k<els.length&&clicked<30;k++){ var el=els[k]; var key=describe(el).path+"|"+describe(el).text; if(seen.has(key)||!el.isConnected||!el.offsetParent) continue; seen.add(key); try{ el.click(); clicked++; }catch(err){ send("error", err.message, err.stack); } await sleep(180); }
    }
    testing=false; send("autotest", JSON.stringify({ clicked: clicked, filled: filled }));
  }
  window.addEventListener("message", function(e){ var d=e.data||{}; if(!d.__aibCmd) return; if(d.__aibCmd==="select"){ selecting=!!d.on; if(!selecting) box.style.display="none"; } if(d.__aibCmd==="autotest") autotest(); });
})();
</script>
<script type="importmap">${json(buildImportMap(deps))}</script>
${usesTailwind ? '<script src="https://cdn.jsdelivr.net/npm/@tailwindcss/browser@4"></script>' : ""}
<style${usesTailwind ? ' type="text/tailwindcss"' : ""}>${allCss.replace(/<\/style/gi, "<\\/style")}</style>
</head><body><div id="root"></div>
<script type="module">
const MODS = ${json(modules)};
const URLS = {};
function load(p, stack) {
  if (URLS[p]) return URLS[p];
  if (stack.includes(p)) throw new Error("Circular import: " + stack.concat(p).join(" -> "));
  if (!(p in MODS)) throw new Error("Module not found: " + p);
  const code = MODS[p].replace(/__LOCAL__\\/([^"']+)/g, (_, d) => load(d, stack.concat(p)));
  URLS[p] = URL.createObjectURL(new Blob([code + "\\n//# sourceURL=" + p], { type: "text/javascript" }));
  return URLS[p];
}
try {
  import(load(${json(entry)}, [])).then(() => window.__aibSend("ready", "ok"), (e) => window.__aibSend("error", e.message, e.stack));
} catch (e) { window.__aibSend("error", e.message, e.stack); }
</script></body></html>`;
  return { ok: true, html, moduleCount: Object.keys(modules).length };
}
