import { NotFoundState } from '../../../components/NotFoundState';
import { cognitoPaths } from '../cognito-paths';

/** What a pool page shows when its user pool does not exist (any more). */
export function PoolNotFoundState({ poolId }: { poolId: string }) {
  return (
    <NotFoundState
      title="User pool not found"
      message={`The user pool ${poolId} does not exist.`}
      backHref={cognitoPaths.userPools}
      backText="Go to user pools"
    />
  );
}
