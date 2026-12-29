import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import FormField from '@cloudscape-design/components/form-field';
import Spinner from '@cloudscape-design/components/spinner';
import { useState } from 'react';

import { formatValue } from '../../ec2-format';
import { CpuOptionsFields } from '../../launch/CpuOptionsFields';
import {
  acceptsDefaultCpuCounts,
  defaultCpuCounts,
  type CpuCountDraft,
} from '../../launch/launch-advanced';
import { formatCpuCounts } from '../../launch-templates/launch-template-format';
import type { InstanceTypeSummary } from '../../shared/ec2-shared-types';
import { useInstanceTypes } from '../../shared/instance-types-queries';
import { instancesApi } from '../instances-api';
import type { InstanceCpuCounts, InstanceDetail, InstanceSummary } from '../instances-types';
import { InstanceDetailGate, InstanceSettingModal } from './InstanceSettingModal';
import { useSaveSetting } from './SettingModals';

const HEADER = 'Change CPU options';

interface CpuOptionsModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

function areSameCounts(
  first: InstanceCpuCounts | null | undefined,
  second: InstanceCpuCounts | null | undefined,
): boolean {
  return first?.coreCount === second?.coreCount && first?.threadsPerCore === second?.threadsPerCore;
}

function CpuOptionsForm({
  instance,
  instanceType,
  isLoading,
  loadError,
  onDismiss,
}: {
  instance: InstanceDetail;
  /** Undefined until the types are loaded. */
  instanceType: InstanceTypeSummary | undefined;
  isLoading: boolean;
  loadError: string | undefined;
  onDismiss: () => void;
}) {
  const [loaded] = useState(() => instance.cpuOptions);
  // Undefined until the user changes something; null is "Use default CPU options"
  const [edited, setEdited] = useState<CpuCountDraft | null>();
  const defaults = instanceType && defaultCpuCounts(instanceType);
  const counts = edited === undefined ? (areSameCounts(loaded, defaults) ? null : loaded) : edited;
  const next = counts ?? defaults;
  const isDefaultRefused =
    instanceType && !acceptsDefaultCpuCounts(instanceType) && !areSameCounts(loaded, defaults);
  const save = useSaveSetting(
    (value: InstanceCpuCounts) => instancesApi.setCpuOptions(instance.instanceId, value),
    {
      success: `Successfully updated CPU options for ${instance.instanceId}`,
      failure: 'Failed to update CPU options',
    },
    onDismiss,
  );

  return (
    <InstanceSettingModal
      header={HEADER}
      instanceId={instance.instanceId}
      submitLabel="Change"
      submitDisabled={!instanceType || !next || areSameCounts(next, loaded)}
      loading={save.isPending}
      error={save.error}
      onSubmit={() => next && save.submit(next)}
      onDismiss={onDismiss}
    >
      <FormField label="Instance type">{formatValue(instance.instanceType)}</FormField>
      <FormField label="Default CPU options of the instance type">
        {formatCpuCounts(defaults)}
      </FormField>
      {loadError && (
        <Alert type="error" header="Failed to load the instance type">
          {loadError}
        </Alert>
      )}
      {isLoading && (
        <Box textAlign="center">
          <Spinner size="large" />
        </Box>
      )}
      {instanceType && (
        <CpuOptionsFields
          instanceType={instanceType}
          counts={counts}
          onChange={setEdited}
          unsupportedText="The instance type has no other CPU options."
          noDefaultText={
            isDefaultRefused
              ? 'The emulator refuses the default of this instance type once it was changed.'
              : undefined
          }
        />
      )}
    </InstanceSettingModal>
  );
}

/** "Change CPU options" of a stopped instance: the default of its type, or fewer vCPUs. */
export function CpuOptionsModal({ instance, onDismiss }: CpuOptionsModalProps) {
  const instanceTypes = useInstanceTypes();
  return (
    <InstanceDetailGate header={HEADER} instanceId={instance.instanceId} onDismiss={onDismiss}>
      {(detail) => (
        <CpuOptionsForm
          instance={detail}
          instanceType={instanceTypes.data?.instanceTypes.find(
            (type) => type.instanceType === detail.instanceType,
          )}
          isLoading={instanceTypes.isPending}
          loadError={instanceTypes.error?.message}
          onDismiss={onDismiss}
        />
      )}
    </InstanceDetailGate>
  );
}
