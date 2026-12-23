import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import { useState } from 'react';

import { useNotifications, useReportError } from '../../../../shell/notifications';
import { changedFields } from '../../shared/changed-fields';
import { instancesApi } from '../instances-api';
import { useUpdateInstance } from '../instances-queries';
import type { InstanceDetail, InstanceSummary, MetadataOptionsInput } from '../instances-types';
import { InstanceDetailGate, InstanceSettingModal } from './InstanceSettingModal';

const HEADER = 'Modify instance metadata options';
// EC2 accepts hop limits of 1-64; new instances get 2 with IMDSv2
const MIN_HOP_LIMIT = 1;
const MAX_HOP_LIMIT = 64;
const DEFAULT_HOP_LIMIT = 2;

interface MetadataOptionsModalProps {
  instance: InstanceSummary;
  onDismiss: () => void;
}

function initialOptions(instance: InstanceDetail): MetadataOptionsInput {
  const options = instance.metadataOptions;
  return {
    httpEndpoint: options?.httpEndpoint === 'disabled' ? 'disabled' : 'enabled',
    httpTokens: options?.httpTokens === 'optional' ? 'optional' : 'required',
    httpPutResponseHopLimit: options?.httpPutResponseHopLimit ?? DEFAULT_HOP_LIMIT,
    httpProtocolIpv6: options?.httpProtocolIpv6 === 'enabled' ? 'enabled' : 'disabled',
    instanceMetadataTags: options?.instanceMetadataTags === 'enabled' ? 'enabled' : 'disabled',
  };
}

function toSwitch(checked: boolean): 'enabled' | 'disabled' {
  return checked ? 'enabled' : 'disabled';
}

function MetadataOptionsForm({
  instance,
  onDismiss,
}: {
  instance: InstanceDetail;
  onDismiss: () => void;
}) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const [loaded] = useState(() => initialOptions(instance));
  const [options, setOptions] = useState(loaded);
  const [hopLimitText, setHopLimitText] = useState(String(options.httpPutResponseHopLimit));
  const update = useUpdateInstance((input: Partial<MetadataOptionsInput>) =>
    instancesApi.setMetadataOptions(instance.instanceId, input),
  );
  const hopLimit = Number(hopLimitText);
  const hopLimitValid =
    Number.isInteger(hopLimit) && hopLimit >= MIN_HOP_LIMIT && hopLimit <= MAX_HOP_LIMIT;
  const metadataEnabled = options.httpEndpoint === 'enabled';

  function change(patch: Partial<MetadataOptionsInput>): void {
    setOptions((current) => ({ ...current, ...patch }));
  }

  function submit(): void {
    if (!hopLimitValid) return;
    update.mutate(changedFields(loaded, { ...options, httpPutResponseHopLimit: hopLimit }), {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `Successfully modified instance metadata options for ${instance.instanceId}`,
        });
        onDismiss();
      },
      onError: (error) => reportError(error, 'Failed to modify instance metadata options'),
    });
  }

  return (
    <InstanceSettingModal
      header={HEADER}
      instanceId={instance.instanceId}
      submitDisabled={!hopLimitValid}
      loading={update.isPending}
      onSubmit={submit}
      onDismiss={onDismiss}
    >
      <FormField label="Instance metadata service">
        <Checkbox
          checked={metadataEnabled}
          onChange={({ detail }) => change({ httpEndpoint: toSwitch(detail.checked) })}
        >
          Enable
        </Checkbox>
      </FormField>
      <FormField
        label="IMDSv2"
        description="With Required, every metadata request must include a session token (IMDSv2)."
      >
        <RadioGroup
          value={options.httpTokens}
          items={[
            { value: 'optional', label: 'Optional', disabled: !metadataEnabled },
            { value: 'required', label: 'Required', disabled: !metadataEnabled },
          ]}
          onChange={({ detail }) =>
            change({ httpTokens: detail.value === 'optional' ? 'optional' : 'required' })
          }
        />
      </FormField>
      <FormField
        label="Metadata response hop limit"
        constraintText={`From ${MIN_HOP_LIMIT} to ${MAX_HOP_LIMIT}.`}
        errorText={
          hopLimitValid ? null : `Enter a whole number from ${MIN_HOP_LIMIT} to ${MAX_HOP_LIMIT}.`
        }
        controlId="metadata-hop-limit"
      >
        <Input
          controlId="metadata-hop-limit"
          type="number"
          inputMode="numeric"
          value={hopLimitText}
          disabled={!metadataEnabled}
          onChange={({ detail }) => setHopLimitText(detail.value)}
        />
      </FormField>
      <FormField label="Allow tags in instance metadata">
        <Checkbox
          checked={options.instanceMetadataTags === 'enabled'}
          disabled={!metadataEnabled}
          onChange={({ detail }) => change({ instanceMetadataTags: toSwitch(detail.checked) })}
        >
          Enable
        </Checkbox>
      </FormField>
      <FormField label="IPv6 endpoint">
        <Checkbox
          checked={options.httpProtocolIpv6 === 'enabled'}
          disabled={!metadataEnabled}
          onChange={({ detail }) => change({ httpProtocolIpv6: toSwitch(detail.checked) })}
        >
          Enable
        </Checkbox>
      </FormField>
    </InstanceSettingModal>
  );
}

export function MetadataOptionsModal({ instance, onDismiss }: MetadataOptionsModalProps) {
  return (
    <InstanceDetailGate header={HEADER} instanceId={instance.instanceId} onDismiss={onDismiss}>
      {(detail) => <MetadataOptionsForm instance={detail} onDismiss={onDismiss} />}
    </InstanceDetailGate>
  );
}
