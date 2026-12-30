import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../config';
import { validationStatusDisplay } from './acm-format';

export function ValidationStatus({ status }: { status: string | null }) {
  if (!status) return EMPTY_VALUE;
  const { type, text } = validationStatusDisplay(status);
  return <StatusIndicator type={type}>{text}</StatusIndicator>;
}
