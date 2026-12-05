import Box from '@cloudscape-design/components/box';
import type { ReactNode } from 'react';

interface DescribedValueProps {
  description: string;
  children: ReactNode;
}

/**
 * A key-value value with the console's small explanatory text above it. The text sits with
 * the value because Cloudscape lays the label out as a single row.
 */
export function DescribedValue({ description, children }: DescribedValueProps) {
  return (
    <>
      <Box variant="small" display="block">
        {description}
      </Box>
      <div>{children}</div>
    </>
  );
}
