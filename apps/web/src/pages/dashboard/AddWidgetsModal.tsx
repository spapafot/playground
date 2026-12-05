import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Modal from '@cloudscape-design/components/modal';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { CONSOLE_HOME_TITLE } from './console-home-title';
import { WIDGET_CATALOG, type WidgetId } from './widget-catalog';

interface AddWidgetsModalProps {
  removedWidgetIds: WidgetId[];
  onAdd: (widgetIds: WidgetId[]) => void;
  onDismiss: () => void;
}

/**
 * Lists the widgets that are not on Console Home. The console drags them in from a palette;
 * a checklist does the same job and also works without a pointer.
 */
export function AddWidgetsModal({ removedWidgetIds, onAdd, onDismiss }: AddWidgetsModalProps) {
  const [selectedIds, setSelectedIds] = useState<WidgetId[]>([]);

  function toggle(widgetId: WidgetId, checked: boolean): void {
    setSelectedIds((current) =>
      checked ? [...current, widgetId] : current.filter((id) => id !== widgetId),
    );
  }

  return (
    <Modal
      visible
      header="Add widgets"
      onDismiss={onDismiss}
      closeAriaLabel="Close dialog"
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button
              variant="primary"
              disabled={selectedIds.length === 0}
              onClick={() => onAdd(selectedIds)}
            >
              Add widgets
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      {removedWidgetIds.length === 0 ? (
        <Box variant="p">Every widget is already on {CONSOLE_HOME_TITLE}.</Box>
      ) : (
        <SpaceBetween size="m">
          {removedWidgetIds.map((widgetId) => (
            <Checkbox
              key={widgetId}
              checked={selectedIds.includes(widgetId)}
              description={WIDGET_CATALOG[widgetId].description}
              onChange={({ detail }) => toggle(widgetId, detail.checked)}
            >
              {WIDGET_CATALOG[widgetId].title}
            </Checkbox>
          ))}
        </SpaceBetween>
      )}
    </Modal>
  );
}
