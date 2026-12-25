import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

interface HelpPanelContextValue {
  /**
   * Opens the help panel. Content replaces the page's default help until the user moves to
   * another page; without content the panel shows the page's default help.
   */
  openHelpPanel: (content?: ReactNode) => void;
  /** Opens the help of an "Info" link of a service page (src/shell/help-topics). */
  openTopicHelp: (topic: string) => void;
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
  /** Content that a page opened, or null for the page's default help. */
  topicContent: ReactNode;
  /** Topic of the "Info" link that opened the panel, or null. */
  topic: string | null;
  resetTopic: () => void;
  contextValue: HelpPanelContextValue;
}

/** State of the help panel, owned by the app shell and shared through HelpPanelContext. */
export function useHelpPanelController(): HelpPanelController {
  const [isOpen, setIsOpen] = useState(false);
  const [topicContent, setTopicContent] = useState<ReactNode>(null);
  const [topic, setTopic] = useState<string | null>(null);

  const openHelpPanel = useCallback((content?: ReactNode) => {
    setTopicContent(content ?? null);
    setTopic(null);
    setIsOpen(true);
  }, []);
  const openTopicHelp = useCallback((nextTopic: string) => {
    setTopicContent(null);
    setTopic(nextTopic);
    setIsOpen(true);
  }, []);
  const resetTopic = useCallback(() => {
    setTopicContent(null);
    setTopic(null);
  }, []);
  const contextValue = useMemo(
    () => ({ openHelpPanel, openTopicHelp }),
    [openHelpPanel, openTopicHelp],
  );

  return { isOpen, setIsOpen, topicContent, topic, resetTopic, contextValue };
}
