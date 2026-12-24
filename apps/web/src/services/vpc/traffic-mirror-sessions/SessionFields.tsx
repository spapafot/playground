import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { OptionalLabel } from '../components/OptionalLabel';
import { LookupSelect } from '../components/LookupSelect';
import { useTrafficMirrorFilters } from '../traffic-mirror-filters/filters-queries';
import { useTrafficMirrorTargets } from '../traffic-mirror-targets/targets-queries';
import { formatIdWithName } from '../vpc-format';
import { type SessionDraft, validateSession } from './session-form';

const TARGET_CONTROL_ID = 'traffic-mirror-session-target';
const FILTER_CONTROL_ID = 'traffic-mirror-session-filter';

interface SessionFieldsProps {
  draft: SessionDraft;
  showErrors: boolean;
  onChange: (changes: Partial<SessionDraft>) => void;
}

/** "Mirror target", on the create and the modify page. */
export function MirrorTargetField({ draft, showErrors, onChange }: SessionFieldsProps) {
  const targets = useTrafficMirrorTargets();
  const errorText = showErrors ? validateSession(draft).targetId : undefined;
  return (
    <FormField
      label="Mirror target"
      description="The traffic mirror target that gets the mirrored traffic."
      controlId={TARGET_CONTROL_ID}
      errorText={errorText}
    >
      <LookupSelect
        controlId={TARGET_CONTROL_ID}
        lookup={targets}
        options={(targets.data ?? []).map(({ trafficMirrorTargetId, name, resourceId }) => ({
          value: trafficMirrorTargetId,
          label: formatIdWithName(trafficMirrorTargetId, name),
          description: resourceId ?? undefined,
        }))}
        selectedValue={draft.targetId}
        onChange={(targetId) => onChange({ targetId })}
        resourceLabel="traffic mirror targets"
        placeholder="Select a traffic mirror target"
        invalid={errorText !== undefined}
      />
    </FormField>
  );
}

/** The "Additional settings" container, on the create and the modify page. */
export function AdditionalSettings({ draft, showErrors, onChange }: SessionFieldsProps) {
  const filters = useTrafficMirrorFilters();
  const errors = showErrors ? validateSession(draft) : {};
  return (
    <Container header={<Header variant="h2">Additional settings</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Session number"
          description="The order in which the sessions of a mirror source are evaluated. 1 is the highest priority."
          constraintText="From 1 to 32766."
          errorText={errors.sessionNumber}
        >
          <Input
            value={draft.sessionNumber}
            inputMode="numeric"
            onChange={({ detail }) => onChange({ sessionNumber: detail.value })}
          />
        </FormField>
        <FormField
          label={<OptionalLabel text="VNI" />}
          description="The VXLAN ID of the session. Without a value, the session gets one."
          constraintText="From 0 to 16777215."
          errorText={errors.virtualNetworkId}
        >
          <Input
            value={draft.virtualNetworkId}
            inputMode="numeric"
            onChange={({ detail }) => onChange({ virtualNetworkId: detail.value })}
          />
        </FormField>
        <FormField
          label={<OptionalLabel text="Packet length" />}
          description="How many bytes of each packet are mirrored. Without a value, the entire packet is mirrored."
          constraintText="From 1 to 8500."
          errorText={errors.packetLength}
        >
          <Input
            value={draft.packetLength}
            inputMode="numeric"
            onChange={({ detail }) => onChange({ packetLength: detail.value })}
          />
        </FormField>
        <FormField
          label="Filter"
          description="The traffic mirror filter that decides which traffic is mirrored."
          controlId={FILTER_CONTROL_ID}
          errorText={errors.filterId}
        >
          <LookupSelect
            controlId={FILTER_CONTROL_ID}
            lookup={filters}
            options={(filters.data ?? []).map(({ trafficMirrorFilterId, name, description }) => ({
              value: trafficMirrorFilterId,
              label: formatIdWithName(trafficMirrorFilterId, name),
              description: description ?? undefined,
            }))}
            selectedValue={draft.filterId}
            onChange={(filterId) => onChange({ filterId })}
            resourceLabel="traffic mirror filters"
            placeholder="Select a traffic mirror filter"
            invalid={errors.filterId !== undefined}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}
