const boundaries = [
  {
    group: ['@alaborderie/*cloud-agents*', '**/cloud-agents/**'],
    message:
      'backstage-ember has no package dependency on cloud-agents. Talk to it through the HTTP and URL contracts in README "Contracts with cloud-agents".',
  },
  {
    group: [
      '@backstage/*/src',
      '@backstage/*/src/**',
      '@backstage/*/dist/**',
      '@alaborderie/*/src',
      '@alaborderie/*/src/**',
      '@alaborderie/*/dist/**',
    ],
    message:
      'Import a package only from its public entry points (its root or /alpha). Files under src/ or dist/ are internals that change without notice.',
  },
];

// ESLint rejects no-restricted-imports patterns that mix strings and objects,
// and the Backstage factory adds strings, so convert them before appending.
module.exports = config => {
  const [severity, options] = config.rules['no-restricted-imports'];
  const patterns = options.patterns.map(p =>
    typeof p === 'string' ? { group: [p] } : p,
  );
  return {
    ...config,
    rules: {
      ...config.rules,
      'no-restricted-imports': [
        severity,
        { ...options, patterns: [...patterns, ...boundaries] },
      ],
    },
  };
};
