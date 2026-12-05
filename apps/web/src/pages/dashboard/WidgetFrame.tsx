import BoardItem from '@cloudscape-design/board-components/board-item';
import ButtonDropdown from '@cloudscape-design/components/button-dropdown';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import type { ReactNode } from 'react';

import { useHelpPanel } from '../../shell/help-panel';
import { createItemI18nStrings } from './board-i18n';

const REMOVE_ACTION_ID = 'remove';

export interface WidgetProps {
  onRemove: () => void;
}

interface WidgetFrameProps extends WidgetProps {
  title: string;
  description?: string;
  /** Help panel content opened by the "Info" link next to the title. */
  helpContent: ReactNode;
  actions?: ReactNode;
  footer?: ReactNode;
  children: ReactNode;
}

/** A Console Home widget: drag handle, title with "Info", actions, a menu to remove it. */
export function WidgetFrame({
  title,
  description,
  helpContent,
  actions,
  footer,
  onRemove,
  children,
}: WidgetFrameProps) {
  const { openHelpPanel } = useHelpPanel();

  return (
    <BoardItem
      header={
        <Header
          variant="h2"
          description={description}
          actions={actions}
          info={
            <Link
              variant="info"
              ariaLabel={`Information about ${title}`}
              onFollow={() => openHelpPanel(helpContent)}
            >
              Info
            </Link>
          }
        >
          {title}
        </Header>
      }
      settings={
        <ButtonDropdown
          variant="icon"
          ariaLabel={`More actions for ${title}`}
          items={[{ id: REMOVE_ACTION_ID, text: 'Remove' }]}
          onItemClick={({ detail }) => {
            if (detail.id === REMOVE_ACTION_ID) {
              onRemove();
            }
          }}
          expandToViewport
        />
      }
      footer={footer}
      i18nStrings={createItemI18nStrings(title)}
    >
      {children}
    </BoardItem>
  );
}
