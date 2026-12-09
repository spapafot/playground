import { useSyncExternalStore } from 'react';

/*
 * The app navbar's open sections and its collapsed state. In the console the navbar outlives a
 * page change; here every page renders its own AmplifyLayout, so the state lives in the module
 * and a section the user opened stays open on the next page.
 */
interface NavbarState {
  isCollapsed: boolean;
  expandedSections: ReadonlySet<string>;
}

const INITIAL_STATE: NavbarState = { isCollapsed: false, expandedSections: new Set() };

let state: NavbarState = INITIAL_STATE;
const listeners = new Set<() => void>();

function setState(next: NavbarState): void {
  state = next;
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getState(): NavbarState {
  return state;
}

export function useNavbarState(): NavbarState {
  return useSyncExternalStore(subscribe, getState, getState);
}

export function setNavbarCollapsed(isCollapsed: boolean): void {
  if (state.isCollapsed !== isCollapsed) {
    setState({ ...state, isCollapsed });
  }
}

export function setNavbarSectionExpanded(sectionId: string, isExpanded: boolean): void {
  if (state.expandedSections.has(sectionId) === isExpanded) {
    return;
  }
  const expandedSections = new Set(state.expandedSections);
  if (isExpanded) {
    expandedSections.add(sectionId);
  } else {
    expandedSections.delete(sectionId);
  }
  setState({ ...state, expandedSections });
}

/** Back to the first visit: navbar open, every section closed. For tests. */
export function resetNavbarState(): void {
  setState(INITIAL_STATE);
}
