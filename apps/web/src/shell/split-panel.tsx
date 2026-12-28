import type { AppLayoutProps } from '@cloudscape-design/components/app-layout';
import SplitPanel, { type SplitPanelProps } from '@cloudscape-design/components/split-panel';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

import { useNarrowScreen } from './use-narrow-screen';

type SplitPanelPosition = AppLayoutProps.SplitPanelPreferences['position'];

/** What a page shows in the shell's split panel, for example the selected row's details. */
export interface SplitPanelDefinition {
  header: string;
  content: ReactNode;
  headerActions?: ReactNode;
  headerDescription?: ReactNode;
  headerInfo?: ReactNode;
  headerBefore?: ReactNode;
  ariaLabel?: string;
  /** Where the panel is until the user moves it. The default is the bottom. */
  position?: SplitPanelPosition;
}

const SPLIT_PANEL_I18N_STRINGS: SplitPanelProps.I18nStrings = {
  preferencesTitle: 'Split panel preferences',
  preferencesPositionLabel: 'Split panel position',
  preferencesPositionDescription: 'Choose the default split panel position for the service.',
  preferencesPositionSide: 'Side',
  preferencesPositionBottom: 'Bottom',
  preferencesConfirm: 'Confirm',
  preferencesCancel: 'Cancel',
  closeButtonAriaLabel: 'Close panel',
  openButtonAriaLabel: 'Open panel',
  resizeHandleAriaLabel: 'Resize split panel',
};

type Listener = () => void;

interface SplitPanelStore {
  getPanel: () => SplitPanelDefinition | null;
  subscribe: (listener: Listener) => () => void;
  register: (ownerId: string, panel: SplitPanelDefinition | null) => void;
  unregister: (ownerId: string) => void;
}

/** Null without a panel. */
function positionOf(panel: SplitPanelDefinition | null): SplitPanelPosition | null {
  return panel && (panel.position ?? 'bottom');
}

/**
 * Keeps the page's panel outside React state: a page sends its panel on every render, and only
 * the panel re-renders, not the whole shell. The shell's state changes only when a panel
 * appears, moves or goes away. Each registration has an owner, so a page that unmounts after the next
 * one registered cannot remove the newer panel.
 */
function createSplitPanelStore(
  onPositionChange: (position: SplitPanelPosition | null) => void,
): SplitPanelStore {
  let owner: string | null = null;
  let panel: SplitPanelDefinition | null = null;
  const listeners = new Set<Listener>();

  function update(nextOwner: string | null, nextPanel: SplitPanelDefinition | null): void {
    const oldPosition = positionOf(panel);
    owner = nextOwner;
    panel = nextPanel;
    listeners.forEach((listener) => listener());
    const position = positionOf(panel);
    if (position !== oldPosition) onPositionChange(position);
  }

  function unregister(ownerId: string): void {
    if (owner === ownerId) update(null, null);
  }

  return {
    getPanel: () => panel,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    register: (ownerId, nextPanel) => {
      if (nextPanel) update(ownerId, nextPanel);
      else unregister(ownerId);
    },
    unregister,
  };
}

interface SplitPanelContextValue {
  store: SplitPanelStore;
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
}

export const SplitPanelContext = createContext<SplitPanelContextValue | null>(null);

function ShellSplitPanel({ store }: { store: SplitPanelStore }) {
  const panel = useSyncExternalStore(store.subscribe, store.getPanel);
  if (!panel) return null;
  return (
    <SplitPanel
      header={panel.header}
      headerActions={panel.headerActions}
      headerDescription={panel.headerDescription}
      headerInfo={panel.headerInfo}
      headerBefore={panel.headerBefore}
      ariaLabel={panel.ariaLabel}
      i18nStrings={SPLIT_PANEL_I18N_STRINGS}
    >
      {panel.content}
    </SplitPanel>
  );
}

type SplitPanelLayoutProps = Pick<
  AppLayoutProps,
  | 'splitPanel'
  | 'splitPanelOpen'
  | 'onSplitPanelToggle'
  | 'splitPanelPreferences'
  | 'onSplitPanelPreferencesChange'
>;

/**
 * The shell side: provide contextValue around the layout and spread layoutProps on it. Pages
 * without a panel get none. A panel stays where the user moved it, on all pages that start with it
 * in the same position.
 */
export function useSplitPanelController(): {
  contextValue: SplitPanelContextValue;
  layoutProps: SplitPanelLayoutProps;
} {
  const [position, setPosition] = useState<SplitPanelPosition | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [chosenPositions, setChosenPositions] = useState<
    Partial<Record<SplitPanelPosition, SplitPanelPosition>>
  >({});
  const [store] = useState(() => createSplitPanelStore(setPosition));
  const startPosition = position ?? 'bottom';
  const contextValue = useMemo(() => ({ store, isOpen, setIsOpen }), [store, isOpen]);

  // The open state and preferences are passed even without a panel: the layout treats a prop
  // that starts undefined as uncontrolled and would ignore later values
  const layoutProps: SplitPanelLayoutProps = {
    splitPanel: position ? <ShellSplitPanel store={store} /> : undefined,
    splitPanelOpen: isOpen,
    onSplitPanelToggle: ({ detail }) => setIsOpen(detail.open),
    splitPanelPreferences: { position: chosenPositions[startPosition] ?? startPosition },
    onSplitPanelPreferencesChange: ({ detail }) =>
      setChosenPositions((current) => ({ ...current, [startPosition]: detail.position })),
  };
  return { contextValue, layoutProps };
}

function useSplitPanelContext(): SplitPanelContextValue {
  const context = useContext(SplitPanelContext);
  if (!context) throw new Error('A split panel must be used inside the AppShell.');
  return context;
}

/**
 * For a page whose panel is a part of its work: opens the panel with the page and closes it when
 * the user leaves. On a narrow screen the panel would cover the page, so it stays closed.
 */
export function useSplitPanelOpenFromStart(): void {
  const { setIsOpen } = useSplitPanelContext();
  const isNarrowScreen = useNarrowScreen();
  useEffect(() => {
    setIsOpen(!isNarrowScreen);
    return () => setIsOpen(false);
  }, [setIsOpen, isNarrowScreen]);
}

/**
 * The page side: shows the panel while the page is mounted; null shows none. Call it on every
 * render with the current content. Returns the open state, for pages that open the panel when a
 * row is selected.
 */
export function useSplitPanel(panel: SplitPanelDefinition | null): {
  isOpen: boolean;
  setOpen: (isOpen: boolean) => void;
} {
  const { store, isOpen, setIsOpen } = useSplitPanelContext();
  const ownerId = useId();

  // No dependency list: the content changes with the page's state, so it is sent every render
  useLayoutEffect(() => {
    store.register(ownerId, panel);
  });
  useLayoutEffect(() => () => store.unregister(ownerId), [store, ownerId]);

  return { isOpen, setOpen: setIsOpen };
}
