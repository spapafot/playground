import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

interface HelpPanelContextValue {
  /**
   * Opens the help panel. Content replaces the page's default help until the user moves to
   * another page; without content the panel shows the page's default help.
   */
  openHelpPanel: (content?: ReactNode) => void;
}

export const HelpPanelContext = createContext<HelpPanelContextValue | null>(null);

export function useHelpPanel(): HelpPanelContextValue {
  const context = useContext(HelpPanelContext);
  if (!context) {
    throw new Error('useHelpPanel must be used inside the app shell');
  }
  return context;
}

export interface HelpPanelController {
  isOpen: boolean;
  setIsOpen: (isOpen: boolean) => void;
  /** Content opened from an "Info" link, or null for the page's default help. */
  topicContent: ReactNode;
  resetTopic: () => void;
  contextValue: HelpPanelContextValue;
}

/** State of the help panel, owned by the app shell and shared through HelpPanelContext. */
export function useHelpPanelController(): HelpPanelController {
  const [isOpen, setIsOpen] = useState(false);
  const [topicContent, setTopicContent] = useState<ReactNode>(null);

  const openHelpPanel = useCallback((content?: ReactNode) => {
    setTopicContent(content ?? null);
    setIsOpen(true);
  }, []);
  const resetTopic = useCallback(() => setTopicContent(null), []);
  const contextValue = useMemo(() => ({ openHelpPanel }), [openHelpPanel]);

  return { isOpen, setIsOpen, topicContent, resetTopic, contextValue };
}
