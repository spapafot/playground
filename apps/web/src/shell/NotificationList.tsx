import Flashbar, { type FlashbarProps } from '@cloudscape-design/components/flashbar';

/**
 * More messages than this fold into one bar, so they do not cover the page. One action can
 * end with a success and two failures ("Secret stored", but its policy and rotation were refused),
 * and folding would hide a failure.
 */
const MAX_OPEN_NOTIFICATIONS = 3;

const FLASHBAR_TEXTS: FlashbarProps.I18nStrings = {
  ariaLabel: 'Notifications',
  notificationBarAriaLabel: 'View all notifications',
  notificationBarText: 'Notifications',
  errorIconAriaLabel: 'Error',
  warningIconAriaLabel: 'Warning',
  successIconAriaLabel: 'Success',
  infoIconAriaLabel: 'Info',
  inProgressIconAriaLabel: 'In progress',
};

/** The messages above a page, the newest first. */
export function NotificationList({ items }: { items: FlashbarProps.MessageDefinition[] }) {
  return (
    <Flashbar
      items={items}
      stackItems={items.length > MAX_OPEN_NOTIFICATIONS}
      i18nStrings={FLASHBAR_TEXTS}
    />
  );
}
