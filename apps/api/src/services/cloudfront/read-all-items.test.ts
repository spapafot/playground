import { expect, it, vi } from 'vitest';
import { type ItemPage, readAllItems } from './read-all-items.js';

it('should read the items of every page until one has no marker, or an empty one', async () => {
  const pages: Record<string, ItemPage<string>> = {
    first: { Items: ['a', 'b'], NextMarker: 'second' },
    second: { NextMarker: 'third' },
    third: { Items: ['c'], NextMarker: '' },
  };
  const readPage = vi.fn(async (marker: string | undefined) => pages[marker ?? 'first']);

  expect(await readAllItems(readPage)).toEqual(['a', 'b', 'c']);
  expect(readPage.mock.calls).toEqual([[undefined], ['second'], ['third']]);
});

it('should read nothing from an answer without a list', async () => {
  expect(await readAllItems(async () => undefined)).toEqual([]);
});
