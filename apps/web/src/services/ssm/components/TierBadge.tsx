import Badge from '@cloudscape-design/components/badge';

import { EMPTY_VALUE } from '../../../config';

export function TierBadge({ tier }: { tier: string | null }) {
  return tier ? <Badge>{tier}</Badge> : EMPTY_VALUE;
}
