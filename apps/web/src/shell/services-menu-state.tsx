import { createContext, useCallback, useContext, useMemo, useState } from 'react';

interface ServicesMenuState {
  isOpen: boolean;
  open: () => void;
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
  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);
  const toggle = useCallback(() => setIsOpen((current) => !current), []);
  return useMemo(() => ({ isOpen, open, close, toggle }), [isOpen, open, close, toggle]);
}
