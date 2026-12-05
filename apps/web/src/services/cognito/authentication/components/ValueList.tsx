import Box from '@cloudscape-design/components/box';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { EMPTY_VALUE } from '../../../../config';

/** A key-value pair's list of values, one per line, as the console lists them; "-" when empty. */
export function ValueList({ values }: { values: readonly string[] }) {
  if (values.length === 0) return <>{EMPTY_VALUE}</>;
  return (
    <SpaceBetween size="xxxs">
      {values.map((value) => (
        <Box key={value}>{value}</Box>
      ))}
    </SpaceBetween>
  );
}
