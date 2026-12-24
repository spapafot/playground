import { useSyncExternalStore } from 'react';

/**
 * The VPC chosen in "Filter by VPC". Playground keeps it in this browser's localStorage, which
 * can be missing or full: the filter then lasts until the page reloads.
 */
export const VPC_FILTER_KEY = 'playground.vpc.filter-vpc';

const VPC_ID_PATTERN = /^vpc-[0-9a-f]+$/;
const listeners = new Set<() => void>();
let unsavedVpcId: string | null = null;

function readVpcId(): string | null {
  try {
    const stored = window.localStorage.getItem(VPC_FILTER_KEY);
    return stored !== null && VPC_ID_PATTERN.test(stored) ? stored : null;
  } catch {
    return unsavedVpcId;
  }
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Another tab changing the filter
  const onStorage = (event: StorageEvent) => {
    if (event.key === VPC_FILTER_KEY || event.key === null) listener();
  };
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Null shows every VPC again. */
export function setVpcFilter(vpcId: string | null): void {
  unsavedVpcId = vpcId;
  try {
    if (vpcId === null) window.localStorage.removeItem(VPC_FILTER_KEY);
    else window.localStorage.setItem(VPC_FILTER_KEY, vpcId);
  } catch {
    // unsavedVpcId holds it
  }
  listeners.forEach((listener) => listener());
}

export function useStoredVpcFilter(): string | null {
  return useSyncExternalStore(subscribe, readVpcId, () => null);
}
