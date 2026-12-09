import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);

function readPackageFile(specifier: string): string {
  return readFileSync(require.resolve(specifier), 'utf8');
}

/** The component files amplify-styles.ts imports, in its import order. */
function kitImportOrder(): string[] {
  const kit = readFileSync(join(import.meta.dirname, 'amplify-styles.ts'), 'utf8');
  return [...kit.matchAll(/'@aws-amplify\/ui-react\/styles\/([\w]+\.layer\.css)'/g)].map(
    (match) => match[1] ?? '',
  );
}

/** Where a component file's first rule sits in Amplify UI's bundled styles.layer.css. */
function bundlePosition(bundle: string, fileName: string): number {
  const css = readPackageFile(`@aws-amplify/ui-react/styles/${fileName}`);
  const body = css.replace(/^@layer[^{]*\{\s*/, '');
  const firstRule = body.slice(0, body.indexOf('}') + 1).trim();
  return bundle.indexOf(firstRule);
}

describe('amplify-styles', () => {
  it("should import Amplify UI's component files in the order of its bundled stylesheet", () => {
    // Arrange
    const bundle = readPackageFile('@aws-amplify/ui-react/styles.layer.css');
    const imported = kitImportOrder();

    // Act
    const positions = imported.map((fileName) => bundlePosition(bundle, fileName));

    // Assert: equal-specificity rules in one layer are decided by source order, so a
    // .amplify-flex rule loaded after .amplify-checkbox stretches the checkbox
    expect(imported.length).toBeGreaterThan(0);
    expect(positions.every((position) => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((first, second) => first - second));
  });
});
