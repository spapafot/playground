import { describe, expect, it } from 'vitest';

import {
  formatCapacity,
  formatCommand,
  formatMonthlyCost,
  formatNodes,
  parseCommand,
  powerBadge,
} from './containers-format';
import { testPowers } from './containers-test-data';

describe('containers format', () => {
  describe('parseCommand', () => {
    it.each([
      ['nginx -g "daemon off;"', ['nginx', '-g', 'daemon off;']],
      ["sh -c 'echo hi'", ['sh', '-c', 'echo hi']],
      ['  run   --port=8080  ', ['run', '--port=8080']],
      ['--name="a b" x', ['--name=a b', 'x']],
      ['say ""', ['say', '']],
      ['', []],
    ])('should split %j into its parts', (text, parts) => {
      // Act
      const result = parseCommand(text);

      // Assert
      expect(result).toEqual(parts);
    });

    it('should answer null when a quote is not closed', () => {
      // Act
      const result = parseCommand('nginx -g "daemon off;');

      // Assert
      expect(result).toBeNull();
    });
  });

  it('should quote the parts that hold spaces so the command parses back the same', () => {
    // Arrange
    const parts = ['nginx', '-g', 'daemon off;', 'say "hi"', ''];

    // Act
    const text = formatCommand(parts);

    // Assert
    expect(text).toBe(`nginx -g "daemon off;" 'say "hi"' ""`);
    expect(parseCommand(text)).toEqual(parts);
  });

  it('should write the capacity as the captured summary does', () => {
    // Arrange
    const micro = testPowers.find((power) => power.name === 'micro');

    // Act
    const oneNode = formatCapacity('micro', 1, micro);
    const unknownPower = formatCapacity('micro', 3, undefined);

    // Assert
    expect(oneNode).toBe('Micro (1 GB RAM, 0.25 vCPUs) × 1 node');
    expect(unknownPower).toBe('Micro × 3 nodes');
  });

  it('should write the monthly cost of every node with the captured space after the dollar', () => {
    // Act
    const cost = formatMonthlyCost(160, 20);

    // Assert
    expect(cost).toBe('$ 3,200 USD');
  });

  it('should give each power its captured badge', () => {
    // Act
    const badges = testPowers.map((power) => powerBadge(power.name));

    // Assert
    expect(badges).toEqual(['Na', 'Mi', 'Sm', 'Md', 'Lg', 'Xl']);
    expect(formatNodes(2)).toBe('× 2 nodes');
  });
});
