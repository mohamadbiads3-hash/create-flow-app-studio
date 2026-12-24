import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/agent")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { userClient } = await import('@/lib/builder/agent.server');
        const auth = request.headers.get("authorization") ?? "";
        const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
        if (!token) return Response.json({ error: "Sign in required" }, { status: 401 });
        const sb = userClient(token);
        const { data: userData, error: authErr } = await sb.auth.getUser(token);
        if (authErr || !userData.user) return Response.json({ error: "Session expired. Sign in again." }, { status: 401 });

        let body: { jobId?: string };
        try { body = await request.json(); } catch { return Response.json({ error: "Invalid JSON" }, { status: 400 }); }
        if (!body.jobId) return Response.json({ error: 'Create and approve a plan before building.' }, { status: 400 });
        const { data: job } = await sb.from('builder_jobs').select('id,user_id').eq('id', body.jobId).single();
        if (!job || job.user_id !== userData.user.id) return Response.json({ error: 'Job not found' }, { status: 404 });
        const { processBuilderJob, backgroundWork } = await import('@/lib/builder/jobs.server');
        backgroundWork(request, processBuilderJob(job.id));
        return Response.json({ accepted: true }, { status: 202, headers: { 'cache-control': 'no-store' } });
      },
    },
  },
});
