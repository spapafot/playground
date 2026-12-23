import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { DescriptionField, isDescriptionValid } from '../components/DescriptionField';
import { trafficMirrorTargetPaths } from '../vpc-paths';
import { NETWORK_INTERFACE_TYPE, TARGET_TYPES } from './target-types';
import { TargetResourceSelect } from './TargetResourceSelect';
import type { MirrorTargetType, TrafficMirrorTargetSettings } from './targets-api';
import { useCreateTrafficMirrorTarget } from './targets-queries';

const TARGET_CONTROL_ID = 'traffic-mirror-target-resource';

export function CreateTrafficMirrorTargetPage() {
  const [description, setDescription] = useState('');
  const [targetType, setTargetType] = useState(NETWORK_INTERFACE_TYPE);
  const [resourceId, setResourceId] = useState<string | null>(null);

  function toSettings(): TrafficMirrorTargetSettings | null {
    if (resourceId === null || !isDescriptionValid(description)) return null;
    return { description: description.trim() || undefined, targetType, resourceId };
  }

  return (
    <CreateResourceForm
      resourceType="traffic mirror target"
      description="A traffic mirror target is the destination for mirrored traffic. Its security group must allow VXLAN traffic (UDP port 4789) from the mirror source."
      paths={trafficMirrorTargetPaths}
      namePlaceholder="my-traffic-mirror-target-01"
      creation={useCreateTrafficMirrorTarget()}
      toSettings={toSettings}
      getId={(target) => target.trafficMirrorTargetId}
    >
      {(showErrors) => {
        const isTargetMissing = showErrors && resourceId === null;
        return [
          <DescriptionField
            key="description"
            value={description}
            showErrors={showErrors}
            onChange={setDescription}
          />,
          <FormField key="type" label="Target type">
            <RadioGroup
              value={targetType}
              items={[...TARGET_TYPES]}
              onChange={({ detail }) => {
                setTargetType(detail.value as MirrorTargetType);
                setResourceId(null);
              }}
            />
          </FormField>,
          <FormField
            key="target"
            label="Target"
            controlId={TARGET_CONTROL_ID}
            errorText={isTargetMissing ? 'Select a target.' : undefined}
          >
            <TargetResourceSelect
              controlId={TARGET_CONTROL_ID}
              targetType={targetType}
              selectedId={resourceId}
              invalid={isTargetMissing}
              onChange={setResourceId}
            />
          </FormField>,
        ];
      }}
    </CreateResourceForm>
  );
}
