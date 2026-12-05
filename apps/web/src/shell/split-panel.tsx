import type { AppLayoutProps } from '@cloudscape-design/components/app-layout';
import SplitPanel, { type SplitPanelProps } from '@cloudscape-design/components/split-panel';
import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';

/** What a page shows in the shell's split panel, for example the selected row's details. */
export interface SplitPanelDefinition {
  header: string;
  content: ReactNode;
  headerActions?: ReactNode;
  headerDescription?: ReactNode;
  headerInfo?: ReactNode;
  headerBefore?: ReactNode;
  ariaLabel?: string;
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

/**
 * Keeps the page's panel outside React state: a page sends its panel on every render, and only
 * the panel re-renders, not the whole shell. The shell's state changes only when a panel
 * appears or goes away. Each registration has an owner, so a page that unmounts after the next
 * one registered cannot remove the newer panel.
 */
function createSplitPanelStore(onPresenceChange: (hasPanel: boolean) => void): SplitPanelStore {
  let owner: string | null = null;
  let panel: SplitPanelDefinition | null = null;
  const listeners = new Set<Listener>();

  function update(nextOwner: string | null, nextPanel: SplitPanelDefinition | null): void {
    const hadPanel = panel !== null;
    owner = nextOwner;
    panel = nextPanel;
    listeners.forEach((listener) => listener());
    if (hadPanel !== (panel !== null)) onPresenceChange(panel !== null);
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
 * without a panel get none. The panel opens at the bottom, as on the console's EC2 lists.
 */
export function useSplitPanelController(): {
  contextValue: SplitPanelContextValue;
  layoutProps: SplitPanelLayoutProps;
} {
  const [hasPanel, setHasPanel] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [preferences, setPreferences] = useState<AppLayoutProps.SplitPanelPreferences>({
    position: 'bottom',
  });
  const [store] = useState(() => createSplitPanelStore(setHasPanel));
  const contextValue = useMemo(() => ({ store, isOpen, setIsOpen }), [store, isOpen]);

  // The open state and preferences are passed even without a panel: the layout treats a prop
  // that starts undefined as uncontrolled and would ignore later values
  const layoutProps: SplitPanelLayoutProps = {
    splitPanel: hasPanel ? <ShellSplitPanel store={store} /> : undefined,
    splitPanelOpen: isOpen,
    onSplitPanelToggle: ({ detail }) => setIsOpen(detail.open),
    splitPanelPreferences: preferences,
    onSplitPanelPreferencesChange: ({ detail }) => setPreferences(detail),
  };
  return { contextValue, layoutProps };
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
  const context = useContext(SplitPanelContext);
  if (!context) throw new Error('useSplitPanel must be used inside the AppShell.');
  const { store, isOpen, setIsOpen } = context;
  const ownerId = useId();

  // No dependency list: the content changes with the page's state, so it is sent every render
  useLayoutEffect(() => {
    store.register(ownerId, panel);
  });
  useLayoutEffect(() => () => store.unregister(ownerId), [store, ownerId]);

  return { isOpen, setOpen: setIsOpen };
}
