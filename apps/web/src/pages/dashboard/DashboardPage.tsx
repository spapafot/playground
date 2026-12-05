import Board, { type BoardProps } from '@cloudscape-design/board-components/board';
import Button from '@cloudscape-design/components/button';
import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type ComponentType, type ReactElement } from 'react';

import { EmptyState } from '../../components/EmptyState';
import { useHelpPanel } from '../../shell/help-panel';
import { BOARD_I18N_STRINGS } from './board-i18n';
import {
  appendWidgets,
  clearStoredLayout,
  createDefaultLayout,
  findRemovedWidgetIds,
  loadLayout,
  saveLayout,
  type ConsoleHomeItem,
  type WidgetData,
} from './console-home-layout';
import { CONSOLE_HOME_TITLE } from './console-home-title';
import { AddWidgetsModal } from './AddWidgetsModal';
import { EmulatorHealthWidget } from './EmulatorHealthWidget';
import { RecentlyVisitedWidget } from './RecentlyVisitedWidget';
import { ResourcesWidget } from './ResourcesWidget';
import type { WidgetId } from './widget-catalog';
import type { WidgetProps } from './WidgetFrame';

import './dashboard.css';

const WIDGET_COMPONENTS: Readonly<Record<WidgetId, ComponentType<WidgetProps>>> = {
  recentlyVisited: RecentlyVisitedWidget,
  resources: ResourcesWidget,
  emulatorHealth: EmulatorHealthWidget,
};

function renderWidget(
  item: BoardProps.Item<WidgetData>,
  actions: BoardProps.ItemActions,
): ReactElement {
  const Widget = WIDGET_COMPONENTS[item.data.widgetId];
  return <Widget onRemove={actions.removeItem} />;
}

export function DashboardPage() {
  const [items, setItems] = useState<ConsoleHomeItem[]>(loadLayout);
  const [isAddWidgetsOpen, setIsAddWidgetsOpen] = useState(false);
  const { openHelpPanel } = useHelpPanel();

  function changeLayout(nextItems: ReadonlyArray<ConsoleHomeItem>): void {
    setItems([...nextItems]);
    saveLayout(nextItems);
  }

  function resetLayout(): void {
    clearStoredLayout();
    setItems(createDefaultLayout());
  }

  function addWidgets(widgetIds: WidgetId[]): void {
    changeLayout(appendWidgets(items, widgetIds));
    setIsAddWidgetsOpen(false);
  }

  const openAddWidgets = () => setIsAddWidgetsOpen(true);

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          info={
            <Link
              variant="info"
              ariaLabel={`Information about ${CONSOLE_HOME_TITLE}`}
              onFollow={() => openHelpPanel()}
            >
              Info
            </Link>
          }
          actions={
            <SpaceBetween direction="horizontal" size="xs">
              <Button onClick={resetLayout}>Reset to default layout</Button>
              <Button variant="primary" iconName="add-plus" onClick={openAddWidgets}>
                Add widgets
              </Button>
            </SpaceBetween>
          }
        >
          {CONSOLE_HOME_TITLE}
        </Header>
      }
    >
      <Board
        items={items}
        renderItem={renderWidget}
        onItemsChange={({ detail }) => changeLayout(detail.items)}
        i18nStrings={BOARD_I18N_STRINGS}
        empty={
          <EmptyState
            title="No widgets"
            description="Add widgets to Console Home, or reset it to the default layout."
            action={<Button onClick={openAddWidgets}>Add widgets</Button>}
          />
        }
      />
      {isAddWidgetsOpen && (
        <AddWidgetsModal
          removedWidgetIds={findRemovedWidgetIds(items)}
          onAdd={addWidgets}
          onDismiss={() => setIsAddWidgetsOpen(false)}
        />
      )}
    </ContentLayout>
  );
}
