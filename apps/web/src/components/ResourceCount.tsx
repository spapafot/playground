import Box from '@cloudscape-design/components/box';

import { EMPTY_VALUE } from '../config';
import { RouterLink } from './RouterLink';

interface ResourceCountProps {
  label: string;
  href: string;
  /** Undefined while the list is loading or when it failed to load. */
  count: number | undefined;
}

/** One resource type on a service dashboard: how many there are, linked to their list. */
export function ResourceCount({ label, href, count }: ResourceCountProps) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <RouterLink href={href} fontSize="display-l" ariaLabel={`${label}: ${count ?? 'loading'}`}>
        {count ?? EMPTY_VALUE}
      </RouterLink>
    </div>
  );
}
