import { supabase } from '@/integrations/supabase/client';
import type { Tables, Json } from '@/integrations/supabase/types';
import { androidTemplate, webTemplate } from './templates';
import { checkAndroidProject, checkWebProject, type BuildResult } from './build-check';
import { MAX_FILE_BYTES, MAX_FILES, normalizeProjectPath } from './paths';
import { loadFiles, publishProject, restoreVersion, saveVersion, type FileMap } from './client';
import { researchForLocalModel } from './research.functions';
import { LOCAL_LIMITS, type OllamaToolDefinition } from './ollama';

export type LocalProject = Pick<Tables<'projects'>, 'id' | 'name' | 'description' | 'platform'>;
export type LocalToolState = {
  changed: boolean;
  previewRequested: boolean;
  searchCount: number;
  build: BuildResult | null;
  changedPaths: Set<string>;
  toolsUsed: string[];
  observedErrors: string[];
};

const objectSchema = (properties: Record<string, unknown>, required: string[] = []) => ({ type: 'object', properties, required, additionalProperties: false });
const pathProperty = { type: 'string', description: 'Project-relative file path' };
const contentProperty = { type: 'string', description: 'Complete file content' };

export const LOCAL_TOOL_DEFINITIONS: OllamaToolDefinition[] = [
  { type: 'function', function: { name: 'create_project', description: 'Initialize an empty project from its platform starter. Never replaces existing files.', parameters: objectSchema({}) } },
  { type: 'function', function: { name: 'list_project_files', description: 'List project file paths and sizes.', parameters: objectSchema({}) } },
  { type: 'function', function: { name: 'read_project_files', description: 'Read up to six relevant project files before editing.', parameters: objectSchema({ paths: { type: 'array', items: { type: 'string' }, minItems: 1, maxItems: 6 } }, ['paths']) } },
  { type: 'function', function: { name: 'create_file', description: 'Create or replace a project file with complete content.', parameters: objectSchema({ path: pathProperty, content: contentProperty }, ['path', 'content']) } },
  { type: 'function', function: { name: 'update_file', description: 'Replace an existing project file with complete content.', parameters: objectSchema({ path: pathProperty, content: contentProperty }, ['path', 'content']) } },
  { type: 'function', function: { name: 'patch_file', description: 'Apply exact unique find/replace edits to one existing file.', parameters: objectSchema({ path: pathProperty, edits: { type: 'array', items: { type: 'object', properties: { find: { type: 'string' }, replace: { type: 'string' } }, required: ['find', 'replace'] }, minItems: 1, maxItems: 12 } }, ['path', 'edits']) } },
  { type: 'function', function: { name: 'delete_file', description: 'Delete a nonessential project file.', parameters: objectSchema({ path: pathProperty }, ['path']) } },
  { type: 'function', function: { name: 'rename_file', description: 'Rename or move a file inside the project.', parameters: objectSchema({ from: pathProperty, to: pathProperty }, ['from', 'to']) } },
  { type: 'function', function: { name: 'search_in_files', description: 'Search project files for a literal string or regular expression.', parameters: objectSchema({ query: { type: 'string' }, regex: { type: 'boolean' } }, ['query']) } },
  { type: 'function', function: { name: 'install_dependency', description: 'Verify and add an npm dependency to a web project.', parameters: objectSchema({ name: { type: 'string' }, version: { type: 'string' }, dev: { type: 'boolean' } }, ['name']) } },
  { type: 'function', function: { name: 'run_build', description: 'Validate source syntax, imports and dependencies. This is source validation, not a production build.', parameters: objectSchema({}) } },
  { type: 'function', function: { name: 'run_tests', description: 'Run source validation and include previously observed preview errors; not a test runner.', parameters: objectSchema({}) } },
  { type: 'function', function: { name: 'get_build_logs', description: 'Return the latest source validation result and preview errors.', parameters: objectSchema({}) } },
  { type: 'function', function: { name: 'fix_build_errors', description: 'Return validation errors and affected file content for targeted repairs.', parameters: objectSchema({}) } },
  { type: 'function', function: { name: 'save_project_version', description: 'Save a restorable snapshot of all project files.', parameters: objectSchema({ description: { type: 'string' } }, ['description']) } },
  { type: 'function', function: { name: 'restore_project_version', description: 'Restore a saved project version by number.', parameters: objectSchema({ version_number: { type: 'integer', minimum: 1 } }, ['version_number']) } },
  { type: 'function', function: { name: 'start_preview', description: 'Request a browser sandbox preview refresh after a successful validation.', parameters: objectSchema({}) } },
  { type: 'function', function: { name: 'export_project', description: 'Confirm the project is ready for ZIP download from the Export button.', parameters: objectSchema({}) } },
  { type: 'function', function: { name: 'deploy_project', description: 'Publish a valid web project to its public URL.', parameters: objectSchema({}) } },
  { type: 'function', function: { name: 'search_web', description: 'Search current public web sources; cite returned URLs. Maximum two searches per request.', parameters: objectSchema({ query: { type: 'string', minLength: 3, maxLength: 300 } }, ['query']) } },
  { type: 'function', function: { name: 'extract_web_page', description: 'Extract a public HTTPS page as untrusted reference data.', parameters: objectSchema({ url: { type: 'string', format: 'uri' } }, ['url']) } },
];

const NPM_NAME = /^(@[a-z0-9][\w.-]*\/)?[a-z0-9][\w.-]*$/;
const BLOCKED_PKGS = new Set(['child_process', 'fs', 'node-pty', 'shelljs']);
const text = (value: unknown, label: string, max = 1000) => {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`Invalid ${label}`);
  return value;
};
const stringList = (value: unknown, max: number) => {
  if (!Array.isArray(value) || value.length < 1 || value.length > max || value.some(item => typeof item !== 'string')) throw new Error('Invalid file list');
  return value as string[];
};

export function validationErrorMessages(build: BuildResult) {
  return build.ok ? [] : build.issues.map(issue => `${issue.file}: ${issue.message}`.slice(0, 1000));
}

async function runLocalBuild(project: LocalProject, state: LocalToolState) {
  const files = await loadFiles(project.id);
  state.build = project.platform === 'android' ? checkAndroidProject(files) : checkWebProject(files);
  state.observedErrors = [...new Set([...state.observedErrors, ...validationErrorMessages(state.build)])].slice(0, 20);
  const { error } = await supabase.from('projects').update({ status: state.build.ok ? 'ready' : 'build_failed', updated_at: new Date().toISOString() }).eq('id', project.id);
  if (error) throw error;
  return state.build;
}

export async function executeLocalTool(project: LocalProject, job: Tables<'builder_jobs'>, name: string, args: Record<string, unknown>, state: LocalToolState): Promise<unknown> {
  state.toolsUsed.push(name);
  const writeFile = async (rawPath: string, content: string, mustExist: boolean | null) => {
    const path = normalizeProjectPath(rawPath);
    if (new TextEncoder().encode(content).length > MAX_FILE_BYTES) throw new Error(`File exceeds ${MAX_FILE_BYTES} bytes`);
    const { data: existing, error: findError } = await supabase.from('project_files').select('id').eq('project_id', project.id).eq('file_path', path).maybeSingle();
    if (findError) throw findError;
    if (mustExist === true && !existing) throw new Error(`${path} does not exist; use create_file`);
    if (!existing) {
      const { count, error } = await supabase.from('project_files').select('id', { count: 'exact', head: true }).eq('project_id', project.id);
      if (error) throw error;
      if ((count ?? 0) >= MAX_FILES) throw new Error(`File limit reached (${MAX_FILES})`);
    }
    const { error } = await supabase.from('project_files').upsert({ project_id: project.id, file_path: path, content, updated_at: new Date().toISOString() }, { onConflict: 'project_id,file_path' });
    if (error) throw error;
    state.changed = true;
    state.changedPaths.add(path);
    return { ok: true, path, bytes: content.length, created: !existing };
  };

  switch (name) {
    case 'create_project': {
      const files = await loadFiles(project.id);
      if (Object.keys(files).length) return { ok: true, message: 'Project already initialized', files: Object.keys(files).length };
      const template = project.platform === 'android' ? androidTemplate(project.name) : webTemplate(project.name, 'blank');
      for (const [path, content] of Object.entries(template)) await writeFile(path, content, null);
      return { ok: true, created: Object.keys(template) };
    }
    case 'list_project_files': {
      const files = await loadFiles(project.id);
      return { ok: true, files: Object.entries(files).map(([path, content]) => ({ path, bytes: content.length })) };
    }
    case 'read_project_files': {
      const paths = stringList(args.paths, 6);
      const files = await loadFiles(project.id);
      return { ok: true, files: paths.map(raw => { const path = normalizeProjectPath(raw); return path in files ? { path, content: files[path]?.slice(0, 12_000) } : { path, error: 'not found' }; }) };
    }
    case 'create_file':
      return writeFile(text(args.path, 'path', 300), typeof args.content === 'string' ? args.content : text(args.content, 'content', MAX_FILE_BYTES), null);
    case 'update_file':
      return writeFile(text(args.path, 'path', 300), typeof args.content === 'string' ? args.content : text(args.content, 'content', MAX_FILE_BYTES), true);
    case 'patch_file': {
      const path = normalizeProjectPath(text(args.path, 'path', 300));
      if (!Array.isArray(args.edits) || args.edits.length < 1 || args.edits.length > 12) throw new Error('Invalid edits');
      const files = await loadFiles(project.id);
      let content = files[path];
      if (content === undefined) throw new Error(`${path} not found`);
      for (const raw of args.edits) {
        const edit = raw as { find?: unknown; replace?: unknown };
        const find = text(edit.find, 'find', 20_000);
        if (typeof edit.replace !== 'string') throw new Error('Invalid replacement');
        const count = content.split(find).length - 1;
        if (count !== 1) throw new Error(`The find text occurs ${count} times in ${path}; it must occur exactly once`);
        content = content.replace(find, () => edit.replace as string);
      }
      return writeFile(path, content, true);
    }
    case 'delete_file': {
      const path = normalizeProjectPath(text(args.path, 'path', 300));
      if (['package.json', 'index.html'].includes(path)) throw new Error(`${path} is required and cannot be deleted`);
      const { error, count } = await supabase.from('project_files').delete({ count: 'exact' }).eq('project_id', project.id).eq('file_path', path);
      if (error) throw error;
      if (!count) throw new Error(`${path} not found`);
      state.changed = true;
      state.changedPaths.add(path);
      return { ok: true, deleted: path };
    }
    case 'rename_file': {
      const from = normalizeProjectPath(text(args.from, 'source path', 300));
      const to = normalizeProjectPath(text(args.to, 'destination path', 300));
      const files = await loadFiles(project.id);
      const content = files[from];
      if (content === undefined) throw new Error(`${from} not found`);
      await writeFile(to, content, null);
      const { error } = await supabase.from('project_files').delete().eq('project_id', project.id).eq('file_path', from);
      if (error) throw error;
      state.changedPaths.add(from);
      return { ok: true, from, to };
    }
    case 'search_in_files': {
      const query = text(args.query, 'query', 200);
      const regex = args.regex === true ? new RegExp(query, 'i') : null;
      const files = await loadFiles(project.id);
      const hits: { path: string; line: number; text: string }[] = [];
      for (const [path, content] of Object.entries(files)) {
        content.split('\n').forEach((line, index) => {
          if (hits.length < 50 && (regex ? regex.test(line) : line.toLowerCase().includes(query.toLowerCase()))) hits.push({ path, line: index + 1, text: line.slice(0, 200) });
        });
      }
      return { ok: true, files: hits };
    }
    case 'install_dependency': {
      if (project.platform !== 'web') throw new Error('npm dependencies are for web projects only');
      const name = text(args.name, 'package name', 214);
      if (!NPM_NAME.test(name) || BLOCKED_PKGS.has(name)) throw new Error(`Package "${name}" is not allowed`);
      const requested = typeof args.version === 'string' ? args.version.replace(/^[\^~]/, '') : '';
      const response = await fetch(`https://registry.npmjs.org/${name.replace('/', '%2F')}`, { headers: { accept: 'application/vnd.npm.install-v1+json' } });
      if (!response.ok) throw new Error(`npm registry returned ${response.status}`);
      const meta = await response.json() as { 'dist-tags': Record<string, string>; versions: Record<string, { peerDependencies?: Record<string, string>; deprecated?: string }> };
      const chosen = requested || meta['dist-tags']?.latest;
      const info = chosen ? meta.versions[chosen] : undefined;
      if (!chosen || !info) throw new Error(`Version not found for ${name}`);
      const files = await loadFiles(project.id);
      const pkg = JSON.parse(files['package.json'] ?? '{}') as { dependencies?: Record<string, string>; devDependencies?: Record<string, string> };
      const key = args.dev === true ? 'devDependencies' : 'dependencies';
      pkg[key] = { ...(pkg[key] ?? {}), [name]: `^${chosen}` };
      await writeFile('package.json', `${JSON.stringify(pkg, null, 2)}\n`, true);
      return { ok: true, name, version: chosen, warnings: info.deprecated ? [info.deprecated] : [] };
    }
    case 'run_build':
      return runLocalBuild(project, state);
    case 'run_tests': {
      const build = await runLocalBuild(project, state);
      const runtimeErrors = Array.isArray(job.runtime_errors) ? job.runtime_errors.map(String).slice(0, 10) : [];
      return { build, runtimeErrors, passed: build.ok && runtimeErrors.length === 0 };
    }
    case 'get_build_logs':
      return { lastBuild: state.build, runtimeErrors: Array.isArray(job.runtime_errors) ? job.runtime_errors.map(String).slice(0, 10) : [] };
    case 'fix_build_errors': {
      const build = await runLocalBuild(project, state);
      const files = await loadFiles(project.id);
      const affected = [...new Set(build.issues.map(issue => issue.file))].slice(0, 6);
      return { ok: build.ok, issues: build.issues, files: affected.map(path => ({ path, content: files[path]?.slice(0, 12_000) ?? null })) };
    }
    case 'save_project_version':
      return { ok: true, version: await saveVersion(project.id, text(args.description, 'description', 300)) };
    case 'restore_project_version': {
      const version = Number(args.version_number);
      if (!Number.isInteger(version) || version < 1) throw new Error('Invalid version number');
      await restoreVersion(project.id, version);
      state.changed = true;
      return { ok: true, restored: version };
    }
    case 'start_preview':
      if (project.platform !== 'web') return { ok: false, message: 'Android projects use the APK build pipeline.' };
      if (!state.build) await runLocalBuild(project, state);
      if (!state.build?.ok) throw new Error('Fix validation errors before preview');
      state.previewRequested = true;
      return { ok: true, message: 'Preview will refresh in the isolated browser sandbox.' };
    case 'export_project': {
      const files = await loadFiles(project.id);
      return { ok: true, files: Object.keys(files).length, message: 'Use Export to download the ZIP.' };
    }
    case 'deploy_project': {
      if (project.platform !== 'web') throw new Error('Only web projects can be published');
      const build = await runLocalBuild(project, state);
      if (!build.ok) throw new Error('Fix validation errors before publishing');
      return publishProject(project.id, project.name);
    }
    case 'search_web': {
      state.searchCount += 1;
      if (state.searchCount > LOCAL_LIMITS.maxSearches) throw new Error('The two-search limit for this request was reached');
      return researchForLocalModel({ data: { action: 'search', projectId: project.id, query: text(args.query, 'search query', 300) } });
    }
    case 'extract_web_page':
      return researchForLocalModel({ data: { action: 'extract', projectId: project.id, url: text(args.url, 'URL', 2000) } });
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export function compactToolResult(result: unknown) {
  return JSON.stringify(result).slice(0, LOCAL_LIMITS.maxToolResultChars);
}

export async function recordResolvedLessons(projectId: string, errors: string[], prompt: string, state: LocalToolState) {
  if (!errors.length || !state.build?.ok || !state.changed) return;
  for (const raw of errors.slice(0, 3)) {
    const errorSignature = raw.trim().slice(0, 1000);
    if (errorSignature.length < 3) continue;
    const lesson = `Resolved during request: ${prompt.slice(0, 300)}. Changed files: ${[...state.changedPaths].slice(0, 12).join(', ') || 'not recorded'}. Source validation passed afterward. Reuse the diagnostic approach and verify the current files before editing.`;
    const { data: existing } = await supabase.from('builder_lessons').select('id,occurrences').eq('project_id', projectId).eq('error_signature', errorSignature).maybeSingle();
    if (existing) {
      await supabase.from('builder_lessons').update({ lesson, occurrences: Math.min(1000, existing.occurrences + 1), updated_at: new Date().toISOString() }).eq('id', existing.id);
    } else {
      await supabase.from('builder_lessons').insert({ project_id: projectId, error_signature: errorSignature, lesson });
    }
  }
}

export function asJsonProgress(events: Record<string, unknown>[]): Json {
  return events.slice(-80) as Json;
}
