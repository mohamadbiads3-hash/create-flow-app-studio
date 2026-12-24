export type JobStatus = 'planning' | 'awaiting_approval' | 'queued' | 'running' | 'completed' | 'failed' | 'paused' | 'cancelled';
export function mayImplement(job: { status: string; approved_at: string | null; plan: string }) {
  return job.status === 'running' && Boolean(job.approved_at) && Boolean(job.plan.trim());
}
export function toolSucceeded(output: unknown): boolean {
  if (!output || typeof output !== 'object') return true;
  const value = output as { ok?: boolean; passed?: boolean };
  return value.ok !== false && value.passed !== false;
}

export function changedPaths(before: Record<string,string>, after: Record<string,string>) {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(path => before[path] !== after[path]).sort();
}

export function canFinishGeneration(changed: boolean, continuation: boolean, toolsUsed: string[]) {
  return changed || (continuation && toolsUsed.includes('run_build'));
}

export function shouldCaptureSnapshot(snapshot: object, progressCount: number, attempts: number) {
  return Object.keys(snapshot).length === 0 && progressCount === 0 && attempts <= 2;
}