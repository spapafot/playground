import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tabs from '@cloudscape-design/components/tabs';
import { useState } from 'react';

import { TagsTable } from '../../../../components/TagsTable';
import { ManageTagsModal } from '../../components/ManageTagsModal';
import { InstanceAlarmsTable } from '../alarms/InstanceAlarmsTable';
import type { InstanceDetail } from '../instances-types';
import { DetailsTab } from './DetailsTab';
import { MonitoringTab } from './MonitoringTab';
import { NetworkingTab } from './NetworkingTab';
import { SecurityTab } from './SecurityTab';
import { StatusMetrics } from './StatusMetrics';
import { StatusTab } from './StatusTab';
import { StorageTab } from './StorageTab';

function TagsTab({ instance }: { instance: InstanceDetail }) {
  const [isManaging, setIsManaging] = useState(false);
  return (
    <>
      <TagsTable
        tags={Object.fromEntries(instance.tags.map((tag) => [tag.key, tag.value]))}
        actions={<Button onClick={() => setIsManaging(true)}>Manage tags</Button>}
      />
      {isManaging && (
        <ManageTagsModal
          resourceId={instance.instanceId}
          tags={instance.tags}
          invalidates={['instances']}
          onDismiss={() => setIsManaging(false)}
        />
      )}
    </>
  );
}

interface InstanceTabsProps {
  instance: InstanceDetail;
  /** The split panel puts the instance summary at the top of the Details tab. */
  inSplitPanel?: boolean;
}

/** The detail tabs, shared by the details page and the list's split panel. */
export function InstanceTabs({ instance, inSplitPanel = false }: InstanceTabsProps) {
  return (
    <Tabs
      ariaLabel="Instance details tabs"
      tabs={[
        {
          id: 'details',
          label: 'Details',
          content: <DetailsTab instance={instance} includeSummary={inSplitPanel} />,
        },
        {
          id: 'status',
          label: 'Status and alarms',
          content: (
            <SpaceBetween size="l">
              <StatusTab instance={instance} />
              <StatusMetrics instance={instance} />
              <InstanceAlarmsTable instance={instance} />
            </SpaceBetween>
          ),
        },
        { id: 'monitoring', label: 'Monitoring', content: <MonitoringTab instance={instance} /> },
        { id: 'security', label: 'Security', content: <SecurityTab instance={instance} /> },
        { id: 'networking', label: 'Networking', content: <NetworkingTab instance={instance} /> },
        { id: 'storage', label: 'Storage', content: <StorageTab instance={instance} /> },
        { id: 'tags', label: 'Tags', content: <TagsTab instance={instance} /> },
      ]}
    />
  );
}
