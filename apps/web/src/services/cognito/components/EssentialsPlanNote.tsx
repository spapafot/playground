import Box from '@cloudscape-design/components/box';

import { RouterLink } from '../../../components/RouterLink';
import { cognitoPaths } from '../cognito-paths';
import { ESSENTIALS_PLAN_TEXT } from '../plan-options';

/** Beside an option that a user pool on the Lite plan cannot use. */
export function EssentialsPlanNote({ poolId }: { poolId: string }) {
  return (
    <Box fontSize="body-s" color="text-body-secondary">
      {ESSENTIALS_PLAN_TEXT} Change the plan on the{' '}
      <RouterLink href={cognitoPaths.section(poolId, 'featurePlan')}>Feature plan</RouterLink> page.
    </Box>
  );
}
