import Tabs from '@cloudscape-design/components/tabs';

import { ActivityTab } from './ActivityTab';
import { AutomaticScalingTab } from './AutomaticScalingTab';
import type { AutoScalingGroupSummary } from './auto-scaling-groups-types';
import { GroupDetailsTab } from './GroupDetailsTab';
import { GroupMonitoringTab } from './GroupMonitoringTab';
import { GroupTagsTab } from './GroupTagsTab';
import { InstanceManagementTab } from './InstanceManagementTab';
import { InstanceRefreshTab } from './InstanceRefreshTab';

/** The tabs of the detail page, also shown in the list's split panel. */
export function AutoScalingGroupTabs({ group }: { group: AutoScalingGroupSummary }) {
  return (
    <Tabs
      tabs={[
        { id: 'details', label: 'Details', content: <GroupDetailsTab group={group} /> },
        { id: 'activity', label: 'Activity', content: <ActivityTab group={group} /> },
        {
          id: 'automatic-scaling',
          label: 'Automatic scaling',
          content: <AutomaticScalingTab group={group} />,
        },
        {
          id: 'instance-management',
          label: 'Instance management',
          content: <InstanceManagementTab group={group} />,
        },
        {
          id: 'instance-refresh',
          label: 'Instance refresh',
          content: <InstanceRefreshTab group={group} />,
        },
        { id: 'monitoring', label: 'Monitoring', content: <GroupMonitoringTab group={group} /> },
        { id: 'tags', label: 'Tags', content: <GroupTagsTab group={group} /> },
      ]}
    />
  );
}
