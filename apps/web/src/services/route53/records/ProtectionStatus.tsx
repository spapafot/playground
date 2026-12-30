import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import type { RecordRow } from './record-rows';

export function ProtectionStatus({ row }: { row: Pick<RecordRow, 'isProtected' | 'protection'> }) {
  if (!row.protection) return EMPTY_VALUE;
  return (
    <StatusIndicator type={row.isProtected ? 'success' : 'stopped'} colorOverride="grey">
      {row.protection}
    </StatusIndicator>
  );
}
