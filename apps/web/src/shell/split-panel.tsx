import ErrorBoundary from '@cloudscape-design/components/error-boundary';
import SplitPanel, { type SplitPanelProps } from '@cloudscape-design/components/split-panel';
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';

import { DEFAULT_SPLIT_PANEL_SHARE, type SplitPanelPosition } from './split-panel-size';
import type { SplitPanelLayoutProps } from './SplitPanelLayout';
import { useNarrowScreen } from './use-narrow-screen';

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
  /** The part of the window that the panel takes until the user resizes it, 0.5 for half. */
  size?: number;
  /** Leaves out the gear that moves the panel. It then stays where the page wants it. */
  hidesPreferences?: boolean;
  /**
   * Closes the side navigation while the panel is open, to leave room for the page beside it. The
   * same option of a route does this for a whole page.
   */
  closesNavigation?: boolean;
  /**
   * Keeps the content mounted while its page mounts anew, as a form with a new key does. Without it
   * each page that shows a panel starts its content anew.
   */
  contentKey?: string;
  /** Runs when the user closes the panel, for a page that keeps the open panel in its address. */
  onClose?: () => void;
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
  /** Another key is another content, which starts with new state: that of another page, for example. */
  getContentKey: () => string | null;
  /** Holds the content of every panel, wherever the panel is. */
  contentElement: HTMLElement;
  isContentPlaced: () => boolean;
  /** Puts the content into the panel. The result takes it out again. */
  placeContent: (place: HTMLElement) => () => void;
  subscribe: (listener: Listener) => () => void;
  register: (ownerId: string, panel: SplitPanelDefinition | null) => void;
  unregister: (ownerId: string) => void;
}

/** What the shell itself has to know about a panel. */
interface SplitPanelStart {
  position: SplitPanelPosition;
  share: number;
  isMovable: boolean;
  closesNavigation: boolean;
}

const START_WITHOUT_PANEL: SplitPanelStart = {
  position: 'bottom',
  share: DEFAULT_SPLIT_PANEL_SHARE.bottom,
  isMovable: true,
  closesNavigation: false,
};

/** Null without a panel. */
function startOf(panel: SplitPanelDefinition | null): SplitPanelStart | null {
  if (!panel) return null;
  const position = panel.position ?? 'bottom';
  return {
    position,
    share: panel.size ?? DEFAULT_SPLIT_PANEL_SHARE[position],
    isMovable: !panel.hidesPreferences,
    closesNavigation: panel.closesNavigation ?? false,
  };
}

function isSameStart(first: SplitPanelStart | null, second: SplitPanelStart | null): boolean {
  return (
    first?.position === second?.position &&
    first?.share === second?.share &&
    first?.isMovable === second?.isMovable &&
    first?.closesNavigation === second?.closesNavigation
  );
}

/**
 * Keeps the page's panel outside React state: a page sends its panel on every render, and only
 * the panel re-renders, not the whole shell. The shell's state changes only when a panel
 * appears, moves or goes away. Each registration has an owner, so a page that unmounts after the next
 * one registered cannot remove the newer panel.
 */
function createSplitPanelStore(
  onStartChange: (start: SplitPanelStart | null) => void,
): SplitPanelStore {
  let owner: string | null = null;
  let panel: SplitPanelDefinition | null = null;
  const listeners = new Set<Listener>();
  const contentElement = document.createElement('div');
  contentElement.style.display = 'contents';
  /** What had the focus when the panel was taken away to be shown at its other place. */
  let focusedElement: HTMLElement | null = null;

  function placeContent(place: HTMLElement): () => void {
    place.append(contentElement);
    if (document.activeElement === document.body) focusedElement?.focus();
    focusedElement = null;
    listeners.forEach((listener) => listener());
    return () => {
      const { activeElement } = document;
      const hasFocus =
        activeElement instanceof HTMLElement && contentElement.contains(activeElement);
      focusedElement = hasFocus ? activeElement : null;
      contentElement.remove();
    };
  }

  function update(nextOwner: string | null, nextPanel: SplitPanelDefinition | null): void {
    const oldStart = startOf(panel);
    owner = nextOwner;
    panel = nextPanel;
    listeners.forEach((listener) => listener());
    const start = startOf(panel);
    if (!isSameStart(start, oldStart)) onStartChange(start);
  }

  function unregister(ownerId: string): void {
    if (owner === ownerId) update(null, null);
  }

  return {
    getPanel: () => panel,
    getContentKey: () => panel?.contentKey ?? owner,
    contentElement,
    isContentPlaced: () => contentElement.isConnected,
    placeContent,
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

/** The place of the content inside Cloudscape's panel. */
function ContentPlace({ store }: { store: SplitPanelStore }) {
  const placeRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(
    () => (placeRef.current ? store.placeContent(placeRef.current) : undefined),
    [store],
  );
  return <div ref={placeRef} style={{ display: 'contents' }} />;
}

/**
 * Waits for its place in the page before it appears for the first time, so the content can measure
 * itself and take the focus when it mounts. After that it stays, also while the panel moves.
 */
function PlacedContent({ store }: { store: SplitPanelStore }) {
  const panel = useSyncExternalStore(store.subscribe, store.getPanel);
  const isPlaced = useSyncExternalStore(store.subscribe, store.isContentPlaced);
  const [wasPlaced, setWasPlaced] = useState(isPlaced);
  if (isPlaced && !wasPlaced) setWasPlaced(true);
  return panel && wasPlaced ? panel.content : null;
}

/**
 * The content of the panel. Cloudscape mounts a panel anew when it moves between the side and the
 * bottom, which would lose the input in it. So the content renders beside the layout, into an
 * element of its own that only changes its place. The layout's error boundary doesn't reach it there.
 */
function SplitPanelContent({ store }: { store: SplitPanelStore }) {
  const contentKey = useSyncExternalStore(store.subscribe, store.getContentKey);
  const header = useSyncExternalStore(store.subscribe, () => store.getPanel()?.header);
  // An error stays with the row that has it: the next row, with another header, starts anew
  const [failedHeader, setFailedHeader] = useState<string>();
  const [failureCount, setFailureCount] = useState(0);
  if (failedHeader !== undefined && failedHeader !== header) {
    setFailedHeader(undefined);
    setFailureCount(failureCount + 1);
  }
  if (contentKey === null) return null;
  return createPortal(
    <ErrorBoundary
      key={`${contentKey} ${failureCount}`}
      suppressNested
      // React writes the error to the browser console itself
      onError={() => setFailedHeader(store.getPanel()?.header)}
    >
      <PlacedContent store={store} />
    </ErrorBoundary>,
    store.contentElement,
  );
}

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
      hidePreferencesButton={panel.hidesPreferences}
      i18nStrings={SPLIT_PANEL_I18N_STRINGS}
    >
      <ContentPlace store={store} />
    </SplitPanel>
  );
}

type SplitPanelControllerProps = Pick<
  SplitPanelLayoutProps,
  | 'splitPanel'
  | 'splitPanelContent'
  | 'splitPanelOpen'
  | 'onSplitPanelToggle'
  | 'splitPanelShare'
  | 'splitPanelPreferences'
  | 'onSplitPanelPreferencesChange'
>;

/**
 * The shell side: provide contextValue around the page and spread layoutProps on SplitPanelLayout.
 * Pages without a panel get none. A panel stays where the user moved it, on all pages that start
 * with it in the same position.
 */
export function useSplitPanelController(): {
  contextValue: SplitPanelContextValue;
  layoutProps: SplitPanelControllerProps;
  /** An open panel wants the side navigation closed. */
  closesNavigation: boolean;
} {
  const [start, setStart] = useState<SplitPanelStart | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [chosenPositions, setChosenPositions] = useState<
    Partial<Record<SplitPanelPosition, SplitPanelPosition>>
  >({});
  const [store] = useState(() => createSplitPanelStore(setStart));
  const {
    position: startPosition,
    share,
    isMovable,
    closesNavigation,
  } = start ?? START_WITHOUT_PANEL;
  const position = (isMovable && chosenPositions[startPosition]) || startPosition;
  const contextValue = useMemo(() => ({ store, isOpen, setIsOpen }), [store, isOpen]);

  // The open state and preferences are passed even without a panel: the layout treats a prop
  // that starts undefined as uncontrolled and would ignore later values
  const layoutProps: SplitPanelControllerProps = {
    splitPanel: start ? <ShellSplitPanel store={store} /> : undefined,
    splitPanelContent: <SplitPanelContent store={store} />,
    splitPanelOpen: isOpen,
    onSplitPanelToggle: ({ detail }) => {
      setIsOpen(detail.open);
      if (!detail.open) store.getPanel()?.onClose?.();
    },
    // A panel that the user moved starts at its new place with the size that is usual there
    splitPanelShare: position === startPosition ? share : DEFAULT_SPLIT_PANEL_SHARE[position],
    splitPanelPreferences: { position },
    onSplitPanelPreferencesChange: ({ detail }) =>
      setChosenPositions((current) => ({ ...current, [startPosition]: detail.position })),
  };
  return { contextValue, layoutProps, closesNavigation: isOpen && closesNavigation };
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
