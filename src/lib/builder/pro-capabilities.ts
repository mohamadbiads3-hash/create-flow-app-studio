// Professional-build guidance injected into every planning and implementation prompt.
export const PRO_CAPABILITIES = [
  'Design-system first: tokens for color, type scale, spacing, radius and shadows in src/index.css',
  'One committed visual direction per app instead of generic defaults',
  'Typography pairing with a clear heading/body hierarchy',
  'Accessible color contrast (WCAG AA) and visible focus states',
  'Responsive layouts verified for phone, tablet and desktop',
  'RTL/LTR aware layouts using logical spacing (ms-/me-, ps-/pe-)',
  'Reusable UI kit under src/components/ui (Button, Card, Input, Modal, Badge, Table, Tabs)',
  'Feature-based folders (src/features/<feature>) for large apps',
  'Typed domain models in src/types',
  'Data access isolated in src/services so screens never hard-code data logic',
  'Central app state via React context + reducer for shared state',
  'Multi-page routing with HashRouter, layouts and a 404 page',
  'App shell: navigation, header, sidebar or bottom tabs as the app needs',
  'Loading skeletons, empty states and error states on every data screen',
  'Form validation with inline, human-readable errors',
  'Toast feedback for every user action',
  'Search, filter, sort and pagination for list screens',
  'Modals, drawers and confirmation dialogs for destructive actions',
  'Dark/light theme support through tokens',
  'Micro-interactions: hover, press and page transitions kept subtle',
  'Real, domain-specific copy and sample content — no lorem ipsum',
  'Error boundary around the app with a recovery action',
  'Performance: memoized lists, lazy pages for large apps',
  'Keyboard navigation and ARIA labels on interactive controls',
  'Small, focused files (under ~250 lines) for maintainability',
  'Incremental large-app delivery: shell and core flows first, then features per pass',
  'Never break existing features: read before edit, patch instead of rewrite',
  'Validation after each batch of files, repairing errors before continuing',
  'Honest status: external services (auth, payments, databases) marked as requiring configuration',
  'Android: Material 3 theme, navigation, ViewModel state and reusable composables',
] as const;

export function proGuidance(platform: string) {
  const web = platform === 'web';
  return `PROFESSIONAL QUALITY STANDARD (apply all that fit the request):
${PRO_CAPABILITIES.filter(c => web ? !c.startsWith('Android:') : !/Tailwind|HashRouter|src\/index\.css|ms-\//.test(c)).map((c, i) => `${i + 1}. ${c}`).join('\n')}
LARGE APPS: plan the architecture (folders, routes, models, services, shared UI) before files; build it in passes and keep every pass runnable.`;
}
