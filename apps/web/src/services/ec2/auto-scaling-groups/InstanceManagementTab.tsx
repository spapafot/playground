import SpaceBetween from '@cloudscape-design/components/space-between';

import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';
import { GroupInstances } from './GroupInstances';
import { LifecycleHooks } from './LifecycleHooks';
import { WarmPool } from './WarmPool';

export function InstanceManagementTab({ group }: { group: AutoScalingGroupSummary }) {
  return (
    <SpaceBetween size="l">
      <GroupInstances group={group} />
      <LifecycleHooks group={group} />
      <WarmPool group={group} />
    </SpaceBetween>
  );
}
