import { createContext, useContext, useEffect } from 'react';

import type { PanelAddress } from '../waf-paths';

/** What the content of a panel can do with the panel. */
export interface PanelNavigation {
  /** The address of another panel of the same web ACL or rule group. */
  hrefOf: (panel?: string, item?: string) => string;
  /** Opens another panel of the same resource. Asks first when there is unsaved input. */
  open: (panel?: string, item?: string) => void;
  /** Opens any page of Playground. Asks first when there is unsaved input. */
  goTo: (href: string) => void;
  /** The same as `open` after a save, when what was typed is stored and there is nothing to ask. */
  finish: (panel?: string, item?: string) => void;
  /** Opens a panel of a resource that a form has just created. */
  finishCreation: (address: PanelAddress) => void;
  /** Closes the panel after its resource was deleted. */
  finishAndClose: () => void;
  setHasUnsavedInput: (hasUnsavedInput: boolean) => void;
}

/** The panel is a part of the shell, so its content gets this from a provider around itself. */
export const PanelNavigationContext = createContext<PanelNavigation | null>(null);

export function usePanelNavigation(): PanelNavigation {
  const navigation = useContext(PanelNavigationContext);
  if (!navigation) throw new Error('This content must be used inside a panel.');
  return navigation;
}

/** For a form in a panel: while `hasUnsavedInput` is true, leaving the panel asks first. */
export function useUnsavedInput(hasUnsavedInput: boolean): void {
  const { setHasUnsavedInput } = usePanelNavigation();
  useEffect(() => {
    setHasUnsavedInput(hasUnsavedInput);
    return () => setHasUnsavedInput(false);
  }, [hasUnsavedInput, setHasUnsavedInput]);
}
