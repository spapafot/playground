import type { MouseEvent, ReactNode } from 'react';

interface DoubleClickGuardProps {
  children: ReactNode;
}

/**
 * Around the button that saves: drops the second click of a double click. The local API can refuse
 * a save so fast that this click would already save again, over a change made elsewhere, before
 * anyone has read the warning.
 */
export function DoubleClickGuard({ children }: DoubleClickGuardProps) {
  function dropRepeatedClick(event: MouseEvent): void {
    // The browser counts the clicks that follow each other at the same place
    if (event.detail <= 1) return;
    event.preventDefault();
    event.stopPropagation();
  }

  return <div onClickCapture={dropRepeatedClick}>{children}</div>;
}
