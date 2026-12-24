import { act, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ platform: "android", saveFile: vi.fn() }));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({
    options,
    useParams: () => ({ projectId: "test-project" }),
  }),
  Link: ({ children }: { children: React.ReactNode }) => <a>{children}</a>,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        limit: () => Promise.resolve({ data: [] }),
        then: (resolve: (value: { data: never[] }) => unknown) => Promise.resolve({ data: [] }).then(resolve),
        single: () => Promise.resolve({ data: { id: "test-project", name: "Project", platform: mocks.platform }, error: null }),
        maybeSingle: () => Promise.resolve({ data: null }),
      };
      return query;
    },
  },
}));
vi.mock("@/lib/builder/client", () => ({
  loadFiles: async () => ({ "src/App.tsx": "export default function App() { return null; }" }),
  saveFile: mocks.saveFile,
  saveVersion: vi.fn(),
  exportZip: vi.fn(),
  publishProject: vi.fn(),
  restoreVersion: vi.fn(),
  wakeBuilderJob: vi.fn(),
}));
vi.mock('@tanstack/react-start', () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock('@/lib/builder/jobs.functions', () => ({ jobAction: vi.fn(), revisePlan: vi.fn() }));
vi.mock('@/lib/builder/local-agent', () => ({ runLocalBuilderJob: vi.fn() }));
vi.mock("@/components/builder/AndroidBuildPanel", () => ({ AndroidBuildPanel: () => null }));
vi.mock("@/components/builder/PreviewFrame", () => ({ PreviewFrame: () => null }));

import { Route } from "@/routes/_authenticated/builder.$projectId";

afterEach(() => vi.clearAllMocks());

describe("Editor lifecycle", () => {
  it.each(["android", "web"])("loads %s data, updates, and unmounts without a hook cleanup crash", async (platform) => {
    mocks.platform = platform;
    const scroll = vi.fn(() => 123);
    // A browser method's return value must never become an effect cleanup.
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: scroll });
    const Editor = Route.options.component;
    if (!Editor) throw new Error("Editor component missing");
    const view = render(<Editor />);
    await waitFor(() => expect(view.getByText("Project", { exact: true })).toBeInTheDocument());
    await waitFor(() => expect(view.container.querySelector("textarea[dir=ltr]")?.textContent).toContain("export default"));
    view.rerender(<Editor />);
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true })));
    await waitFor(() => expect(mocks.saveFile).toHaveBeenCalledWith("test-project", "src/App.tsx", "export default function App() { return null; }"));
    expect(() => view.unmount()).not.toThrow();
    mocks.saveFile.mockClear();
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key: "s", ctrlKey: true })));
    expect(mocks.saveFile).not.toHaveBeenCalled();
  });
});