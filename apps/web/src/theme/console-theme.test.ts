import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

import { generateThemeStylesheet } from '@cloudscape-design/components/theming';
import { describe, expect, it } from 'vitest';

import { consoleTheme } from './console-theme';
import { BLUE, NEUTRAL } from './palette';

const CLOUDSCAPE_PROPERTY_PATTERN = /--shadow-[a-z0-9-]+(?=:)/g;

function readCloudscapeBaseTheme(): string {
  const require = createRequire(import.meta.url);
  const packageRoot = dirname(require.resolve('@cloudscape-design/components/package.json'));
  return readFileSync(join(packageRoot, 'internal/base-theme/styles.scoped.css'), 'utf8');
}

describe('console theme', () => {
  it('should override the primary button and accent colors when applied', () => {
    // Act
    const stylesheet = generateThemeStylesheet({ theme: consoleTheme });

    // Assert
    expect(stylesheet).toMatch(
      new RegExp(`--color-background-button-primary-default-[a-z0-9]+:${NEUTRAL.n800}`),
    );
    expect(stylesheet).toMatch(new RegExp(`--color-text-accent-[a-z0-9]+:${BLUE.b500}`));
  });

  it('should write green badges in white, because dark text on the green is hard to read', () => {
    const stylesheet = generateThemeStylesheet({ theme: consoleTheme });

    expect(stylesheet).toMatch(new RegExp(`--color-text-badge-green-[a-z0-9]+:${NEUTRAL.white}`));
  });

  it('should write blue badges in blue on light blue', () => {
    const stylesheet = generateThemeStylesheet({ theme: consoleTheme });

    expect(stylesheet).toMatch(new RegExp(`--color-background-badge-blue-[a-z0-9]+:${BLUE.b100}`));
    expect(stylesheet).toMatch(new RegExp(`--color-text-badge-blue-[a-z0-9]+:${BLUE.b500}`));
  });

  it('should only override custom properties that the installed Cloudscape defines', () => {
    // Arrange
    const overrides = readFileSync(join(import.meta.dirname, 'console-theme.css'), 'utf8');
    const baseTheme = readCloudscapeBaseTheme();

    // Act
    const overriddenProperties = overrides.match(CLOUDSCAPE_PROPERTY_PATTERN) ?? [];

    // Assert
    expect(overriddenProperties.length).toBeGreaterThan(0);
    for (const property of overriddenProperties) {
      expect(baseTheme).toContain(`${property}:`);
    }
  });

  it('should turn off contextual alternates so an x between digits stays an x in IDs', () => {
    // Arrange
    const overrides = readFileSync(join(import.meta.dirname, 'console-theme.css'), 'utf8');

    // Act
    const rule = /html,\s*input,\s*textarea,\s*select,\s*button\s*\{([^}]*)\}/.exec(overrides);

    // Assert
    expect(rule?.[1]).toContain("font-feature-settings: 'calt' 0;");
  });
});
