module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment:
        'Circular imports make modules impossible to reason about in isolation.',
      from: {},
      to: { circular: true },
    },
    {
      name: 'no-orphans',
      severity: 'error',
      comment: 'Every module must be reachable from an entry point.',
      from: {
        orphan: true,
        // Test files and e2e specs are entry points — discovered by their
        // runners, imported by nothing.
        pathNot: [
          '\\.d\\.ts$',
          '^src/test-setup\\.ts$',
          '\\.test\\.tsx?$',
          '^e2e/',
        ],
      },
      to: {},
    },
    {
      name: 'src-not-to-e2e',
      severity: 'error',
      comment: 'Production code must never depend on e2e test code.',
      from: { path: '^src' },
      to: { path: '^e2e' },
    },
    {
      name: 'src-not-to-tests',
      severity: 'error',
      comment: 'Production code must never depend on unit test code.',
      from: { path: '^src', pathNot: '\\.test\\.tsx?$' },
      to: { path: '\\.test\\.tsx?$' },
    },
    {
      name: 'library-not-to-site',
      severity: 'error',
      comment:
        'Published library code must not depend on site, demo, editor, or backend modules.',
      from: {
        path: '^src/(freeflow|ui|flow-studio)/',
        pathNot: '\\.test\\.tsx?$',
      },
      to: {
        path: '^src/(editor|examples|demos|docs|export|landing|workspace|ui-showcase|workflow-editor|collaboration)/',
      },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    tsConfig: { fileName: 'config/tsconfig.app.json' },
  },
}
