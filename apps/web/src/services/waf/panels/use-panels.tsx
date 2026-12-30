import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { useSplitPanel } from '../../../shell/split-panel';
import { useLeavePageGuard } from '../../../shell/use-leave-page-guard';
import type { PanelAddress, PanelAddressing } from '../waf-paths';
import { LeavePageDialog } from './LeavePageDialog';
import { useReturnedFocus } from './panel-focus';
import { type PanelNavigation, PanelNavigationContext } from './panel-navigation';

const HALF_OF_THE_WINDOW = 0.5;

export interface PanelDefinition {
  title: string;
  content: ReactNode;
  headerActions?: ReactNode;
}

interface Panels {
  /** The panel that is on the screen; null when none is open. */
  address: PanelAddress | null;
  open: (address: PanelAddress) => void;
  /**
   * Opens any page or panel of Playground, for buttons and menus. Asks first when there is unsaved
   * input. The router can't hold a navigation, so a page with panels must not navigate by itself.
   */
  goTo: (href: string) => void;
  /** Closes the panel without a question, after its resource was deleted. */
  discard: () => void;
  /** The question before unsaved input is lost. The page has to show it. */
  leaveDialog: ReactNode;
}

const pathOf = (href: string) => new URL(href, window.location.origin).pathname;

/** The content of a panel. It takes the focus when that went away with the panel before it. */
function PanelFrame({ isNext, children }: { isNext: boolean; children: ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (isNext && document.activeElement === document.body) frame.current?.focus();
  }, [isNext]);
  return (
    <div ref={frame} tabIndex={-1} className="waf-panel-frame">
      {children}
    </div>
  );
}

/**
 * The side panels of a page. The address of the open panel is in the query, so a link to it,
 * a reload and the back button work, and the list keeps its filter. Whatever changes the address,
 * a panel with unsaved input stays on the screen until the user agrees to leave it.
 */
export function usePanels(
  addressing: PanelAddressing,
  render: (address: PanelAddress) => PanelDefinition,
  /** The panel for a new resource, when the list creates it in one. */
  createPanel?: PanelDefinition,
): Panels {
  const { pathname, search } = useLocation();
  const navigate = useNavigate();
  const [shownSearch, setShownSearch] = useState(search);
  /** The user has gone from one panel to another. A page must not take the focus when it loads. */
  const [hasMoved, setHasMoved] = useState(false);
  const [hasUnsavedInput, setHasUnsavedInput] = useState(false);
  const [heldHref, setHeldHref] = useState<string | null>(null);
  useLeavePageGuard(hasUnsavedInput, setHeldHref);

  if (search !== shownSearch && !hasUnsavedInput) {
    setShownSearch(search);
    setHasMoved(true);
  }
  const isHeld = hasUnsavedInput && (search !== shownSearch || heldHref !== null);

  const address = useMemo(
    () => addressing.read(new URLSearchParams(shownSearch)),
    [addressing, shownSearch],
  );

  const hrefOfPanel = useCallback(
    (panelAddress: PanelAddress) => {
      const query = addressing.toQuery(panelAddress).toString();
      return query ? `${pathname}?${query}` : pathname;
    },
    [addressing, pathname],
  );

  // Another panel of this page is held by its address, another page only here
  const goTo = useCallback(
    (href: string) => {
      if (hasUnsavedInput && pathOf(href) !== pathname) setHeldHref(href);
      else navigate(href);
    },
    [hasUnsavedInput, navigate, pathname],
  );

  const discard = useCallback(() => {
    setHasUnsavedInput(false);
    navigate(pathname);
  }, [navigate, pathname]);

  const navigation = useMemo((): PanelNavigation => {
    const hrefOf = (panel?: string, item?: string) =>
      address ? hrefOfPanel({ key: address.key, panel, item }) : pathname;
    return {
      hrefOf,
      open: (panel, item) => navigate(hrefOf(panel, item)),
      goTo,
      finish: (panel, item) => {
        setHasUnsavedInput(false);
        navigate(hrefOf(panel, item));
      },
      finishCreation: (created) => {
        setHasUnsavedInput(false);
        navigate(hrefOfPanel(created));
      },
      finishAndClose: discard,
      setHasUnsavedInput,
    };
  }, [address, discard, goTo, hrefOfPanel, navigate, pathname]);

  const isCreating = addressing.isCreating(new URLSearchParams(shownSearch));
  const definition = address ? render(address) : (isCreating && createPanel) || null;
  const isOpen = definition !== null;
  const splitPanel = useSplitPanel(
    definition && {
      header: definition.title,
      headerActions: definition.headerActions,
      content: (
        // A form must never keep the input of another panel
        <PanelNavigationContext.Provider key={shownSearch} value={navigation}>
          <PanelFrame isNext={hasMoved}>{definition.content}</PanelFrame>
        </PanelNavigationContext.Provider>
      ),
      position: 'side',
      size: HALF_OF_THE_WINDOW,
      hidesPreferences: true,
      closesNavigation: true,
      onClose: () => {
        // The shell has closed the panel, which would lose the input before the user agreed to it
        if (hasUnsavedInput) splitPanel.setOpen(true);
        navigate(pathname);
      },
    },
  );
  const { setOpen } = splitPanel;
  useEffect(() => {
    setOpen(isOpen);
  }, [isOpen, setOpen, search]);
  // The next page with a panel starts with it closed
  useEffect(() => () => setOpen(false), [setOpen]);

  useReturnedFocus(isOpen);

  function stay(): void {
    setHeldHref(null);
    if (search !== shownSearch) navigate(`${pathname}${shownSearch}`);
  }

  function leave(): void {
    setHasUnsavedInput(false);
    setHeldHref(null);
    if (heldHref !== null) navigate(heldHref);
  }

  return {
    address,
    open: (nextAddress) => navigate(hrefOfPanel(nextAddress)),
    goTo,
    discard,
    leaveDialog: isHeld && <LeavePageDialog onLeave={leave} onStay={stay} />,
  };
}
