import { describe, expect, it } from 'vitest';
import { mayImplement, toolSucceeded, changedPaths, canFinishGeneration, shouldCaptureSnapshot } from '@/lib/builder/job-rules';
describe('Builder approval and truthful results', () => {
  it('never implements before explicit approval', () => {
    expect(mayImplement({ status: 'running', approved_at: null, plan: 'Build a shop' })).toBe(false);
    expect(mayImplement({ status: 'awaiting_approval', approved_at: null, plan: 'Build a shop' })).toBe(false);
    expect(mayImplement({ status: 'running', approved_at: '2026-11-12', plan: 'Build a shop' })).toBe(true);
  });
  it('does not present failed checks as success', () => {
    expect(toolSucceeded({ ok: false, issues: [] })).toBe(false);
    expect(toolSucceeded({ passed: false })).toBe(false);
    expect(toolSucceeded({ ok: true })).toBe(true);
  });
  it('does not accept a plan-only response as implementation', () => {
    expect(canFinishGeneration(false, false, [])).toBe(false);
    expect(canFinishGeneration(false, true, [])).toBe(false);
    expect(canFinishGeneration(true, false, ['create_file'])).toBe(true);
    expect(canFinishGeneration(false, true, ['run_build'])).toBe(true);
  });
  it('reports actual added changed and removed files', () => {
    expect(changedPaths({ 'old.ts': 'old', 'same.ts': 'same', 'edit.ts': 'before' }, { 'new.ts': 'new', 'same.ts': 'same', 'edit.ts': 'after' })).toEqual(['edit.ts','new.ts','old.ts']);
  });
  it('preserves an empty initial snapshot when resuming generated files', () => {
    expect(shouldCaptureSnapshot({}, 0, 2)).toBe(true);
    expect(shouldCaptureSnapshot({}, 7, 3)).toBe(false);
    expect(shouldCaptureSnapshot({ 'src/App.tsx': 'original' }, 0, 2)).toBe(false);
  });
});