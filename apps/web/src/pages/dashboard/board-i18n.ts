import type { BoardProps } from '@cloudscape-design/board-components/board';
import type { BoardItemProps } from '@cloudscape-design/board-components/board-item';

import type { WidgetData } from './console-home-layout';

type BoardItem = BoardProps.Item<WidgetData>;

/** Handle descriptions copied from the Console Home capture. */
const DRAG_HANDLE_DESCRIPTION =
  'Use Space or Enter to activate drag, arrow keys to move, Space or Enter to submit, or ' +
  'Escape to discard. Make sure to temporarily disable any screen reader navigation feature ' +
  'that might interfere with the functionality of the arrow keys.';
const RESIZE_HANDLE_DESCRIPTION =
  'Use Space or Enter to activate resize, arrow keys to move, Space or Enter to submit, or ' +
  'Escape to discard.';

export function createItemI18nStrings(title: string): BoardItemProps.I18nStrings {
  return {
    dragHandleAriaLabel: `Drag handle for ${title}`,
    dragHandleAriaDescription: DRAG_HANDLE_DESCRIPTION,
    resizeHandleAriaLabel: `Resize handle for ${title}`,
    resizeHandleAriaDescription: RESIZE_HANDLE_DESCRIPTION,
  };
}

function describeOperation(
  operationAnnouncement: string,
  conflicts: readonly BoardItem[],
  disturbed: readonly BoardItem[],
): string {
  const conflictsAnnouncement =
    conflicts.length > 0
      ? `Conflicts with ${conflicts.map((item) => item.data.title).join(', ')}.`
      : '';
  const disturbedAnnouncement = disturbed.length > 0 ? `Disturbed ${disturbed.length} items.` : '';
  return [operationAnnouncement, conflictsAnnouncement, disturbedAnnouncement]
    .filter(Boolean)
    .join(' ');
}

/** Screen reader announcements, worded like the Cloudscape board examples. */
export const BOARD_I18N_STRINGS: BoardProps.I18nStrings<WidgetData> = {
  liveAnnouncementDndStarted: (operationType) =>
    operationType === 'resize' ? 'Resizing' : 'Dragging',
  liveAnnouncementDndItemReordered: (operation) => {
    const target =
      operation.direction === 'horizontal'
        ? `column ${operation.placement.x + 1}`
        : `row ${operation.placement.y + 1}`;
    return describeOperation(`Item moved to ${target}.`, operation.conflicts, operation.disturbed);
  },
  liveAnnouncementDndItemResized: (operation) => {
    const size =
      operation.direction === 'horizontal'
        ? `columns ${operation.placement.width}${operation.isMinimalColumnsReached ? ' (minimal)' : ''}`
        : `rows ${operation.placement.height}${operation.isMinimalRowsReached ? ' (minimal)' : ''}`;
    return describeOperation(`Item resized to ${size}.`, operation.conflicts, operation.disturbed);
  },
  liveAnnouncementDndItemInserted: (operation) =>
    describeOperation(
      `Item inserted to column ${operation.placement.x + 1}, row ${operation.placement.y + 1}.`,
      operation.conflicts,
      operation.disturbed,
    ),
  liveAnnouncementDndCommitted: (operationType) => `${operationType} committed`,
  liveAnnouncementDndDiscarded: (operationType) => `${operationType} discarded`,
  liveAnnouncementItemRemoved: (operation) =>
    describeOperation(`Removed item ${operation.item.data.title}.`, [], operation.disturbed),
  navigationAriaLabel: 'Board navigation',
  navigationAriaDescription: 'Click on non-empty item to move focus over',
  navigationItemAriaLabel: (item) => (item ? item.data.title : 'Empty'),
};
