import Alert from '@cloudscape-design/components/alert';

import { RouterLink } from '../../../components/RouterLink';
import { kinesisPaths } from '../kinesis-paths';

interface NotForCapacityModeProps {
  streamName: string;
  children: string;
}

/** Instead of a form for a setting that only the other capacity mode has. */
export function NotForCapacityMode({ streamName, children }: NotForCapacityModeProps) {
  return (
    <Alert type="info">
      {children}{' '}
      <RouterLink href={kinesisPaths.edit(streamName, 'edit-capacity-mode')}>
        Edit capacity mode
      </RouterLink>
    </Alert>
  );
}
