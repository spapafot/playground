import Alert from '@cloudscape-design/components/alert';

import { toolStatus } from '../tools-format';

interface StatusReasonsProps {
  status: string | null;
  reasons: readonly string[];
}

/** Why something failed. The service also gives reasons for a change that goes well, which warn of nothing. */
export function StatusReasons({ status, reasons }: StatusReasonsProps) {
  if (reasons.length === 0 || toolStatus(status)?.type !== 'error') return null;
  return (
    <Alert type="error" header="Status reasons">
      {reasons.join(' ')}
    </Alert>
  );
}
