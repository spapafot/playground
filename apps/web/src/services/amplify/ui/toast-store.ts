import type { ReactNode } from 'react';

export type AmplifyToastType = 'success' | 'error';

export interface AmplifyToastInput {
  type: AmplifyToastType;
  message: ReactNode;
}

export interface AmplifyToast extends AmplifyToastInput {
  /** Changes with every toast, so a repeated message still renders as a new one. */
  id: number;
}

/** How long a toast stays: errors stay longer so they can be read. */
export const TOAST_DURATION_MS: Readonly<Record<AmplifyToastType, number>> = {
  success: 6000,
  error: 12000,
};

type Listener = () => void;

/*
 * Module state rather than React state: pages often navigate right after showing a toast (delete
 * an app, then the list shows "Successfully deleted ..."), which unmounts the page that showed it.
 * Every Amplify page renders the current toast through AmplifyRoot, and the timer keeps running
 * across that navigation.
 */
let currentToast: AmplifyToast | null = null;
let nextToastId = 1;
let hideTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<Listener>();

function emitChange(): void {
  for (const listener of listeners) {
    listener();
  }
}

function clearHideTimer(): void {
  if (hideTimer !== undefined) {
    clearTimeout(hideTimer);
    hideTimer = undefined;
  }
}

/** Shows a toast, replacing the one on screen (the console shows one at a time). */
export function showAmplifyToast(toast: AmplifyToastInput): void {
  clearHideTimer();
  currentToast = { ...toast, id: nextToastId++ };
  hideTimer = setTimeout(dismissAmplifyToast, TOAST_DURATION_MS[toast.type]);
  emitChange();
}

export function dismissAmplifyToast(): void {
  clearHideTimer();
  if (currentToast === null) {
    return;
  }
  currentToast = null;
  emitChange();
}

export function subscribeToAmplifyToast(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAmplifyToast(): AmplifyToast | null {
  return currentToast;
}
