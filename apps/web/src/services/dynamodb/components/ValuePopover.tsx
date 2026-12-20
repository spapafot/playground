import Popover from '@cloudscape-design/components/popover';
import type { ReactNode } from 'react';

import type { BillingMode } from '../dynamodb-types';

interface ValuePopoverProps {
  /** The value as it shows; it becomes the dotted trigger. */
  children: ReactNode;
  header?: string;
  content: ReactNode;
}

/**
 * A table value that explains itself on click, like the console's popover triggers. Without a
 * header it has no dismiss button: Cloudscape wants a header beside one, and a click outside
 * closes the popover anyway.
 */
export function ValuePopover({ children, header, content }: ValuePopoverProps) {
  return (
    <Popover
      triggerType="text"
      position="top"
      size="medium"
      header={header}
      dismissButton={header !== undefined}
      content={content}
    >
      {children}
    </Popover>
  );
}

export const CAPACITY_MODE_POPOVERS: Record<BillingMode, string> = {
  PAY_PER_REQUEST:
    "On-demand capacity mode charges for the reads and writes your application performs. You don't need to say how much throughput you expect.",
  PROVISIONED:
    'Provisioned capacity mode charges for the read and write capacity units you set, whether or not your application uses them.',
};

export const PERIODIC_VALUE_POPOVER =
  'DynamoDB updates this value about every six hours, so recent changes might not show yet.';

export const ITEM_COUNT_POPOVER = `${PERIODIC_VALUE_POPOVER} Choose Get live item count for the current number.`;

export function ttlPopover(isOn: boolean): string {
  return isOn
    ? 'DynamoDB deletes items whose TTL attribute holds a time in the past, usually within a few days of that time.'
    : 'Items stay in the table until you delete them. Turn on TTL to delete expired items automatically.';
}

export function deletionProtectionPopover(isOn: boolean): string {
  return isOn
    ? "The table can't be deleted until you turn off deletion protection."
    : 'The table can be deleted. Turn on deletion protection to prevent that.';
}
