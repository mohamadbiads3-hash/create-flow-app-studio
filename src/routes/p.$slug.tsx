import { createFileRoute, notFound } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { PreviewFrame } from "@/components/builder/PreviewFrame";

const getDeployment = createServerFn({ method: "GET" })
  .inputValidator((d: { slug: string }) => d)
  .handler(async ({ data }) => {
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const sb = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
      auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
      global: { fetch: (input, init) => { const h = new Headers(init?.headers); if (h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization"); h.set("apikey", key); return fetch(input, { ...init, headers: h }); } },
    });
    const { data: dep } = await sb.from("deployments").select("slug, files_snapshot, updated_at").eq("slug", data.slug).eq("status", "live").maybeSingle();
    if (!dep) return null;
    const files = dep.files_snapshot as Record<string, string>;
    const title = files["index.html"]?.match(/<title>([^<]*)<\/title>/)?.[1] ?? dep.slug;
    return { files, title };
  });

export const Route = createFileRoute("/p/$slug")({
  loader: async ({ params }) => {
    const dep = await getDeployment({ data: { slug: params.slug } });
    if (!dep) throw notFound();
    return dep;
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: loaderData?.title ?? "Published app" },
      { name: "description", content: `${loaderData?.title ?? "App"} — built with AI App Builder` },
      { property: "og:title", content: loaderData?.title ?? "Published app" },
      { property: "og:description", content: "Built with AI App Builder" },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Published,
});

function Published() {
  const { files } = Route.useLoaderData();
  return (
    <div className="h-screen w-screen">
      <PreviewFrame files={files} runKey={1} running fullScreen />
    </div>
  );
}
