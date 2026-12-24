import '@testing-library/jest-dom/vitest';

import { cleanup, configure } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

import {
  assertNoCloudscapeWarnings,
  takeCloudscapeWarnings,
  watchCloudscapeWarnings,
} from './cloudscape-warnings';
import {
  assertNoFlattenedFragments,
  takeFlattenedFragments,
  watchFragments,
} from './fragment-guard';

// Ace needs a real browser and loads lazily; a textarea keeps form tests fast and typeable.
vi.mock('../components/JsonEditor', () => import('./JsonEditorStub'));
// CodeMirror measures layout that jsdom lacks; the Amplify kit's stub is a textarea too.
vi.mock(
  '../services/amplify/ui/CodeMirrorEditor',
  () => import('../services/amplify/ui/CodeMirrorEditorStub'),
);

// Whole-app renders with lazy routes can take far longer than the 1 second default when the
// test files run in parallel.
const ASYNC_QUERY_TIMEOUT_MS = 15000;
// Cloudscape repeats errors and messages in a hidden live region about two seconds later, so a slow
// test would find the same text twice.
const IGNORED_BY_TEXT_QUERIES = 'script, style, [aria-live][aria-atomic]';
configure({
  asyncUtilTimeout: ASYNC_QUERY_TIMEOUT_MS,
  defaultIgnore: IGNORED_BY_TEXT_QUERIES,
});

// Cloudscape measures layout through these browser APIs, which jsdom does not implement.
class ResizeObserverShim implements ResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function matchMediaShim(query: string): MediaQueryList {
  return {
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => false,
  };
}

vi.stubGlobal('ResizeObserver', ResizeObserverShim);
vi.stubGlobal('matchMedia', matchMediaShim);
Element.prototype.scrollIntoView = () => {};

watchFragments();
watchCloudscapeWarnings();

afterEach(() => {
  const flattenedFragments = takeFlattenedFragments();
  const cloudscapeWarnings = takeCloudscapeWarnings();
  cleanup();
  vi.unstubAllGlobals();
  vi.stubGlobal('ResizeObserver', ResizeObserverShim);
  vi.stubGlobal('matchMedia', matchMediaShim);
  window.localStorage.clear();
  assertNoFlattenedFragments(flattenedFragments);
  assertNoCloudscapeWarnings(cloudscapeWarnings);
});
