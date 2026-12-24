import { defineRailway, github, project, service } from 'railway/iac';
// This repository manages only its own resources in the environment. Other
// repositories export their own partial name.
// See https://docs.railway.com/infrastructure-as-code#multi-repo-projects
export const partial = 'evidential-fe';
export default defineRailway(() => {
  const evidentialFe = service('evidential-fe', {
    source: github('agency-fund/evidential-fe', { branch: 'main', checkSuites: true, rootDirectory: '/' }),
    build: {
      buildEnvironment: 'V3',
      builder: 'DOCKERFILE',
      dockerfilePath: 'Dockerfile.railway',
      watchPatterns: [
        '.dockerignore',
        '.gitignore',
        'Dockerfile.railway',
        'next*',
        'orval.config.ts',
        'package*.json',
        'pnpm-lock.yaml',
        'pnpm-workspace.yaml',
        'public',
        'sentry*',
        'tsconfig.json',
        'src/**',
      ],
    },
    healthcheck: '/health',
    replicas: { 'europe-west4-drams3a': 1 },
    deploy: { limitOverride: { containers: { cpu: 4, memoryBytes: 4000000000 } } },
    domains: ['app.evidential.dev'],
    networking: { privateNetworkEndpoint: 'xngin-dash' },
  });

  return project('xngin', {
    variables: { managed: false },
    resources: [evidentialFe],
  });
});
