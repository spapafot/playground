import FormField from '@cloudscape-design/components/form-field';

import { NetworkInterfaceSelect } from '../components/NetworkInterfaceSelect';
import { useTrafficMirrorTargets } from '../traffic-mirror-targets/targets-queries';

const CONTROL_ID = 'traffic-mirror-session-source';

interface MirrorSourceFieldProps {
  sourceId: string | null;
  showErrors: boolean;
  onChange: (sourceId: string) => void;
}

/** "Mirror source". An interface that is a mirror target cannot be one. */
export function MirrorSourceField({ sourceId, showErrors, onChange }: MirrorSourceFieldProps) {
  const targets = useTrafficMirrorTargets();
  const isMissing = showErrors && sourceId === null;
  return (
    <FormField
      label="Mirror source"
      description="The network interface whose traffic is mirrored."
      controlId={CONTROL_ID}
      errorText={isMissing ? 'Select a network interface.' : undefined}
    >
      <NetworkInterfaceSelect
        controlId={CONTROL_ID}
        selectedId={sourceId}
        invalid={isMissing}
        onChange={onChange}
        getDisabledReason={({ networkInterfaceId }) => {
          const target = targets.data?.find(({ resourceId }) => resourceId === networkInterfaceId);
          return target && `It is the traffic mirror target ${target.trafficMirrorTargetId}.`;
        }}
      />
    </FormField>
  );
}
