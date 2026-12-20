import Box from '@cloudscape-design/components/box';
import type { ReactNode } from 'react';

/**
 * The name cell of a picker row that can't be chosen, with the reason under the name: a
 * disabled table row has no tooltip of its own.
 */
export function LockedName({ children, reason }: { children: ReactNode; reason?: string }) {
  if (reason === undefined) return <>{children}</>;
  return (
    <div>
      {children}
      <Box variant="small" color="text-status-inactive">
        {reason}
      </Box>
    </div>
  );
}
