import { createRequire } from 'node:module';

/**
 * On React 19, Cloudscape's layout components keep a fragment as one child, so the items inside
 * it lose the gaps, columns or joined borders the layout should give them. Each layout child gets
 * one wrapper element, so a wrapper with several elements in it shows the bug, whether the
 * fragment is written in place or returned by a component.
 *
 * It can't see a fragment whose items are text or portals (modals), or one whose second item no
 * test renders.
 */
const require = createRequire(import.meta.url);
const componentsPath = require
  .resolve('@cloudscape-design/components/package.json')
  .replace('package.json', '');

/** Reads the installed version's own class names, so an upgrade can't leave old ones here. */
function cloudscapeClass(stylesPath: string, name: string): string {
  const styles = require(componentsPath + stylesPath) as { default: Record<string, string> };
  const className = styles.default[name];
  if (!className) throw new Error(`Cloudscape's ${stylesPath} has no "${name}" class any more.`);
  return className;
}

const LAYOUT_NAMES = new Map([
  [cloudscapeClass('space-between/styles.selectors.js', 'child'), 'SpaceBetween'],
  // ColumnLayout renders a Grid unless it has a minColumnWidth
  [cloudscapeClass('grid/styles.selectors.js', 'restore-pointer-events'), 'Grid or ColumnLayout'],
  [
    cloudscapeClass('column-layout/flexible-column-layout/styles.selectors.js', 'item'),
    'ColumnLayout',
  ],
  [cloudscapeClass('control-group/styles.selectors.js', 'control'), 'ControlGroup'],
]);

const CLOUDSCAPE_MARKUP = [
  // KeyValuePairs puts the dt and dd of each pair in one column: they belong together
  'dt, dd',
  // The DateRangePicker keeps its calendar and the calendar's hidden live region in one child
  [
    cloudscapeClass('date-range-picker/styles.selectors.js', 'calendar-container'),
    cloudscapeClass('date-range-picker/test-classes/styles.selectors.js', 'calendar-aria-live'),
  ]
    .map((className) => `.${className}`)
    .join(', '),
];

const MAX_TEXT_LENGTH = 50;
const found = new Set<string>();

function describeItem(item: Element): string {
  const text = (item.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT_LENGTH);
  return text === '' ? `<${item.tagName.toLowerCase()}>` : `"${text}"`;
}

function checkWrapper(wrapper: Element, layoutName: string): void {
  if (wrapper.childElementCount < 2) return;
  const items = Array.from(wrapper.children);
  if (CLOUDSCAPE_MARKUP.some((selector) => items.every((item) => item.matches(selector)))) return;
  found.add(`${layoutName}: ${items.map(describeItem).join(' + ')}`);
}

function checkMutations(mutations: MutationRecord[]): void {
  for (const { target, addedNodes } of mutations) {
    if (addedNodes.length === 0 || !(target instanceof Element)) continue;
    for (const [className, layoutName] of LAYOUT_NAMES) {
      if (target.classList.contains(className)) checkWrapper(target, layoutName);
      for (const node of addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.classList.contains(className)) checkWrapper(node, layoutName);
        for (const wrapper of node.getElementsByClassName(className)) {
          checkWrapper(wrapper, layoutName);
        }
      }
    }
  }
}

const observer = new MutationObserver(checkMutations);

/** Watches everything the tests of this file render, including dialogs that close again. */
export function watchFragments(): void {
  observer.observe(document, { childList: true, subtree: true });
}

/** The layout children with several items since the last call, which it forgets. */
export function takeFlattenedFragments(): string[] {
  checkMutations(observer.takeRecords());
  const fragments = Array.from(found);
  found.clear();
  return fragments;
}

export function assertNoFlattenedFragments(fragments: string[]): void {
  if (fragments.length === 0) return;
  throw new Error(
    'A Cloudscape layout got a fragment as one child, so the items in it have no spacing. Wrap ' +
      'them in a SpaceBetween with the size and direction of the layout instead of <>...</>:\n' +
      fragments.map((fragment) => `- ${fragment}`).join('\n'),
  );
}
