import { createContext, useCallback, useContext, useMemo, useState } from 'react';

import type { ServiceCategory } from '../services/categories';

/** An entry of the menu's left panel. */
export type ServicesMenuSection = 'recentlyVisited' | 'favorites' | 'allServices' | ServiceCategory;

/** The console opens the menu on the recently visited services. */
const DEFAULT_SECTION: ServicesMenuSection = 'recentlyVisited';

interface ServicesMenuState {
  isOpen: boolean;
  /** The section that the menu shows when it opens. */
  initialSection: ServicesMenuSection;
  open: (section?: ServicesMenuSection) => void;
  close: () => void;
  toggle: () => void;
}

export const ServicesMenuContext = createContext<ServicesMenuState | null>(null);

/** Lets pages open the top bar's Services menu, as Console Home's "All services" button does. */
export function useServicesMenu(): ServicesMenuState {
  const context = useContext(ServicesMenuContext);
  if (!context) {
    throw new Error('useServicesMenu must be used inside the app shell');
  }
  return context;
}

export function useServicesMenuState(): ServicesMenuState {
  const [isOpen, setIsOpen] = useState(false);
  const [initialSection, setInitialSection] = useState<ServicesMenuSection>(DEFAULT_SECTION);
  const open = useCallback((section: ServicesMenuSection = DEFAULT_SECTION) => {
    setInitialSection(section);
    setIsOpen(true);
  }, []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => {
    setInitialSection(DEFAULT_SECTION);
    setIsOpen((current) => !current);
  }, []);
  return useMemo(
    () => ({ isOpen, initialSection, open, close, toggle }),
    [isOpen, initialSection, open, close, toggle],
  );
}
