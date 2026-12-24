# Roadmap
- [x] Fix plan-only completion reporting; verify real files and interactive counter after editor navigation
- [x] Add twenty builder capabilities, enumerated below
- [x] Persist plans and enforce explicit approval before AI file changes
- [x] Persist leased background jobs, checkpoints, progress, cancel and bounded recovery
- [x] Connect web research/extraction and enable Google and Lovable sign-in
- [x] Refresh builder surfaces, plan controls, inspection and mobile layout
- [x] Test approval rules, completion truthfulness, lifecycle and saved-file comparisons
- [x] Resume hosted Cloud — auth and database are healthy
- [x] Add automatically discovered Ollama models with resource limits, web tools and error learning — discovery, guarded planning, approval, tools and checkpoints verified with an isolated Ollama test server; real model hardware was unavailable
- [x] Apply credit-resume recovery and recheck authenticated flows — Cloud healthy and signed-in project/model flows verified
- [ ] Verify scheduled continuation on the published app — requires active Cloud and publishing current code
- [ ] Complete Google OAuth end to end — requires active Cloud and interactive Google authorization
- [x] Verify and guard editor lifecycle against the reported runtime crash
- [x] Projects, auth, data isolation
- [x] AI agent with real tools (Gemini)
- [x] Sandboxed live preview, versions, undo/redo, ZIP export, publish at /p/<slug>
- [x] Android source generation + GitHub Actions APK pipeline
- [ ] Produce and verify a real APK — build repository returned 404; repository access must be corrected
- [ ] GitHub sync of web projects (future)

## Twenty delivered capabilities
1. Stored implementation plans
2. Explicit approval gate
3. Plan editing before approval
4. Copy plan
5. Download plan
6. Persisted background requests
7. Saved progress and partial responses
8. Explicit cancellation
9. Bounded checkpoint continuation
10. Pre-request file snapshots
11. Before/after file comparison
12. Search across file contents
13. Source/import validation
14. Repair-plan action from validation errors
15. Download diagnostic report
16. Dependency inventory
17. Request history
18. Unsaved-edit protection
19. Public web search
20. Public web-page extraction

Source validation is not a full production build or executed test suite. Earlier signed-in browser checks confirmed zero files before approval, real files after approval, completion after leaving the editor, and a working counter button. Current hosted rechecks are blocked by paused Cloud.

- [x] Add 30 professional-quality capabilities to builder planning and implementation prompts
- [x] Self-testing preview (auto-test clicks controls, reports errors, Fix with AI)
- [x] Click-to-edit: select an element in the preview and request a change to it
- [x] Image to app: uploaded design is read by AI and added to the plan request
- [ ] Working database and sign-in inside generated apps — needs its own design (per-app data service and end-user accounts)
