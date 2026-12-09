import { describe, expect, it } from 'vitest';

import { buildSpecFor, repositoryName } from './git-draft';

describe('git-draft', () => {
  it('should take the app name from the last path segment without .git', () => {
    expect(repositoryName('https://github.com/owner/my-site.git')).toBe('my-site');
    expect(repositoryName('https://gitlab.com/group/sub/app/')).toBe('app');
    expect(repositoryName('not a url')).toBe('');
  });

  it('should build a frontend build spec from the command and directory', () => {
    // Act
    const spec = buildSpecFor('npm run build', 'dist');

    // Assert
    expect(spec).toContain('version: 1\nfrontend:\n');
    expect(spec).toContain('        - npm run build\n');
    expect(spec).toContain('    baseDirectory: dist\n');
  });

  it('should nest a monorepo build spec under applications with its appRoot', () => {
    // Act
    const spec = buildSpecFor('npm run build', 'dist', 'apps/web');

    // Assert
    expect(spec).toContain('applications:\n  - frontend:\n      phases:\n');
    expect(spec).toContain('          - npm run build\n');
    expect(spec.trimEnd().endsWith('    appRoot: apps/web')).toBe(true);
  });
});
