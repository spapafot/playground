import Box from '@cloudscape-design/components/box';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../components/RouterLink';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { cognitoPaths } from '../cognito-paths';
import { useUserPool } from '../cognito-queries';
import type { UserPoolSummary } from '../cognito-types';
import { useUserPools } from '../pools/pools-queries';

const LABEL = 'Current user pool';

/** Pools can share a name, so the ID tells them apart. */
function toPoolOption({ id, name }: Pick<UserPoolSummary, 'id' | 'name'>): SelectProps.Option {
  return { value: id, label: name, description: id };
}

/** "Current user pool" at the top of the side navigation: opens the overview of another pool. */
export function PoolSwitcher({ poolId }: { poolId: string }) {
  const navigate = useNavigate();
  const { data: pool } = useUserPool(poolId);
  // Every page of a pool has the switcher, so the list is only read once somebody uses it
  const [used, setUsed] = useState(false);
  const pools = useUserPools(used);
  return (
    <SpaceBetween size="xs">
      <div>
        <Box float="right">
          <RouterLink href={cognitoPaths.userPools}>View all</RouterLink>
        </Box>
        <Box fontWeight="bold">{LABEL}</Box>
      </div>
      <Select
        ariaLabel={LABEL}
        filteringType="auto"
        filteringAriaLabel="Find user pools"
        filteringPlaceholder="Find user pools"
        expandToViewport
        options={(pools.data ?? []).map(toPoolOption)}
        selectedOption={toPoolOption({ id: poolId, name: pool?.name ?? poolId })}
        empty="No user pools found"
        onFocus={() => setUsed(true)}
        onChange={({ detail }) =>
          navigate(cognitoPaths.section(detail.selectedOption.value ?? poolId, 'overview'))
        }
        {...lookupStatusProps(pools, 'Loading user pools')}
      />
    </SpaceBetween>
  );
}
