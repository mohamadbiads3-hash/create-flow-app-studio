import { useMemo, useState } from "react";
import { ChevronDown, ChevronRight, FileCode2, Folder } from "lucide-react";
import { cn } from "@/lib/utils";

type Node = { name: string; path: string; children?: Node[] };

function buildTree(paths: string[]): Node[] {
  const root: Node = { name: "", path: "", children: [] };
  for (const p of paths.sort()) {
    let cur = root;
    p.split("/").forEach((seg, i, arr) => {
      const path = arr.slice(0, i + 1).join("/");
      let next = cur.children!.find((c) => c.name === seg);
      if (!next) {
        next = { name: seg, path, children: i < arr.length - 1 ? [] : undefined };
        cur.children!.push(next);
      }
      cur = next;
    });
  }
  const sort = (n: Node[]): Node[] =>
    n.sort((a, b) => (!!b.children === !!a.children ? a.name.localeCompare(b.name) : a.children ? -1 : 1)).map((x) => (x.children ? { ...x, children: sort(x.children) } : x));
  return sort(root.children!);
}

export function FileExplorer({ paths, selected, onSelect }: { paths: string[]; selected: string | null; onSelect: (p: string) => void }) {
  const tree = useMemo(() => buildTree(paths), [paths]);
  return <div className="py-1 text-sm">{tree.map((n) => <TreeNode key={n.path} node={n} depth={0} selected={selected} onSelect={onSelect} />)}</div>;
}

function TreeNode({ node, depth, selected, onSelect }: { node: Node; depth: number; selected: string | null; onSelect: (p: string) => void }) {
  const [open, setOpen] = useState(depth < 2);
  const pad = { paddingInlineStart: 8 + depth * 12 };
  if (node.children) {
    return (
      <div>
        <button className="flex w-full items-center gap-1 py-1 text-muted-foreground hover:text-foreground" style={pad} onClick={() => setOpen(!open)}>
          {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5 rtl:rotate-180" />}
          <Folder className="size-3.5 text-accent" />
          <span className="truncate">{node.name}</span>
        </button>
        {open && node.children.map((c) => <TreeNode key={c.path} node={c} depth={depth + 1} selected={selected} onSelect={onSelect} />)}
      </div>
    );
  }
  return (
    <button
      className={cn("flex w-full items-center gap-1.5 py-1 hover:bg-muted", selected === node.path && "bg-muted text-primary")}
      style={{ paddingInlineStart: 22 + depth * 12 }}
      onClick={() => onSelect(node.path)}
    >
      <FileCode2 className="size-3.5 shrink-0" />
      <span className="truncate">{node.name}</span>
    </button>
  );
}
