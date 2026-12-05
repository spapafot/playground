import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';

import { LoadingState } from '../../../components/LoadingState';
import { useSplitPanel } from '../../../shell/split-panel';
import { instanceLabel } from './instance-rules';
import { useInstance } from './instances-queries';
import type { InstanceSummary } from './instances-types';
import { InstanceTabs } from './tabs/InstanceTabs';

function SelectedInstance({ instanceId }: { instanceId: string }) {
  const instance = useInstance(instanceId);
  if (instance.data) return <InstanceTabs instance={instance.data} inSplitPanel />;
  if (instance.error) {
    return (
      <Alert type="error" header="Failed to load the instance">
        {instance.error.message}
      </Alert>
    );
  }
  return <LoadingState text="Loading instance details" />;
}

/**
 * The list's split panel: the selected instance's tabs, or a prompt to select one. The
 * console's alarm and health cards are left out, because the emulator has no such data.
 */
export function useInstanceSplitPanel(selected: readonly InstanceSummary[]) {
  const single = selected.length === 1 ? selected[0] : undefined;
  const header = single
    ? instanceLabel(single)
    : selected.length > 1
      ? `${selected.length} instances selected`
      : 'Select an instance';
  return useSplitPanel({
    header,
    ariaLabel: 'Instance details',
    content: single ? (
      <SelectedInstance key={single.instanceId} instanceId={single.instanceId} />
    ) : (
      <Box color="text-status-inactive">Select an instance above to see its details.</Box>
    ),
  });
}
