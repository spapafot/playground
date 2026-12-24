import Checkbox from '@cloudscape-design/components/checkbox';
import ColumnLayout from '@cloudscape-design/components/column-layout';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { LogGroupField } from '../components/LogGroupField';
import {
  DPD_TIMEOUT_ACTIONS,
  LOG_OUTPUT_FORMATS,
  STARTUP_ACTIONS,
  trimLogGroupArn,
  TUNNEL_LIST_FIELDS,
  TUNNEL_LOG_FIELDS,
  TUNNEL_NUMBER_FIELDS,
  type TunnelDraft,
  type TunnelErrors,
  type TunnelLogDraft,
} from './tunnel-form';
import type { InsideIpVersion } from './vpn-connections-api';

const VISIBLE_TOKENS = 4;
const PRE_SHARED_KEY_CONSTRAINT =
  '8 to 64 letters, digits, periods and underscores, not starting with 0.';
const INSIDE_CIDR_TEXTS = {
  ipv4: {
    label: 'Inside IPv4 CIDR',
    constraint: 'A /30 block of 169.254.0.0/16.',
    placeholder: '169.254.10.0/30',
  },
  ipv6: {
    label: 'Inside IPv6 CIDR',
    constraint: 'A /126 block of fd00::/8.',
    placeholder: 'fd00:10::/126',
  },
} as const;

interface TunnelLogFieldsProps {
  label: string;
  description: string;
  /** Unique on the page, which can show both tunnels. */
  controlId: string;
  log: TunnelLogDraft;
  errorText?: string;
  onChange: (log: TunnelLogDraft) => void;
}

function TunnelLogFields({
  label,
  description,
  controlId,
  log,
  errorText,
  onChange,
}: TunnelLogFieldsProps) {
  const formatControlId = `${controlId}-format`;
  return (
    <SpaceBetween size="s">
      <FormField label={label}>
        <Checkbox
          checked={log.isEnabled}
          description={description}
          onChange={({ detail }) => onChange({ ...log, isEnabled: detail.checked })}
        >
          Enable
        </Checkbox>
      </FormField>
      {log.isEnabled && (
        <ColumnLayout columns={2}>
          <LogGroupField
            label="Amazon CloudWatch log group"
            controlId={`${controlId}-group`}
            value={log.logGroupArn}
            toValue={({ arn }) => trimLogGroupArn(arn)}
            errorText={errorText}
            onChange={(logGroupArn) => onChange({ ...log, logGroupArn })}
          />
          <FormField label="Output format" controlId={formatControlId}>
            <Select
              controlId={formatControlId}
              options={LOG_OUTPUT_FORMATS.map((format) => ({ value: format, label: format }))}
              selectedOption={{ value: log.outputFormat, label: log.outputFormat }}
              onChange={({ detail }) =>
                onChange({ ...log, outputFormat: detail.selectedOption.value ?? log.outputFormat })
              }
            />
          </FormField>
        </ColumnLayout>
      )}
    </SpaceBetween>
  );
}

interface TunnelFieldsProps {
  /** 1 or 2, for the labels. */
  tunnelNumber: number;
  draft: TunnelDraft;
  insideIpVersion?: InsideIpVersion;
  /** The tunnel exists, so EC2 keeps the value of a field that is empty. */
  isSaved?: boolean;
  /** Empty before the first submit. */
  errors: TunnelErrors;
  onChange: (draft: TunnelDraft) => void;
}

/** Every option of one tunnel, in Create VPN connection and in Modify VPN tunnel options. */
export function TunnelFields({
  tunnelNumber,
  draft,
  insideIpVersion = 'ipv4',
  isSaved = false,
  errors,
  onChange,
}: TunnelFieldsProps) {
  const [isKeyVisible, setIsKeyVisible] = useState(false);
  const update = (changes: Partial<TunnelDraft>) => onChange({ ...draft, ...changes });
  const insideCidr = INSIDE_CIDR_TEXTS[insideIpVersion];
  const emptyText = isSaved
    ? 'Leave it empty to keep the current one.'
    : 'Leave it empty to let AWS choose one.';
  return (
    <SpaceBetween size="l">
      <FormField
        label={`${insideCidr.label} for tunnel ${tunnelNumber}`}
        constraintText={`${insideCidr.constraint} ${emptyText}`}
        errorText={errors.insideCidr}
      >
        <Input
          value={draft.insideCidr}
          placeholder={insideCidr.placeholder}
          onChange={({ detail }) => update({ insideCidr: detail.value })}
        />
      </FormField>
      <SpaceBetween size="xs">
        <FormField
          label={`Pre-shared key for tunnel ${tunnelNumber}`}
          constraintText={`${PRE_SHARED_KEY_CONSTRAINT} ${emptyText}`}
          errorText={errors.preSharedKey}
        >
          <Input
            type={isKeyVisible ? 'text' : 'password'}
            value={draft.preSharedKey}
            autoComplete={false}
            onChange={({ detail }) => update({ preSharedKey: detail.value })}
          />
        </FormField>
        <Checkbox checked={isKeyVisible} onChange={({ detail }) => setIsKeyVisible(detail.checked)}>
          Show pre-shared key
        </Checkbox>
      </SpaceBetween>
      <ColumnLayout columns={2}>
        {TUNNEL_LIST_FIELDS.map(({ key, label, values }) => (
          <FormField key={key} label={label} errorText={errors[key]}>
            <Multiselect
              options={values.map((value) => ({ value, label: value }))}
              selectedOptions={draft[key].map((value) => ({ value, label: value }))}
              tokenLimit={VISIBLE_TOKENS}
              placeholder="Select values"
              deselectAriaLabel={(option) => `Remove ${option.label}`}
              onChange={({ detail }) =>
                update({ [key]: detail.selectedOptions.map((option) => option.value ?? '') })
              }
            />
          </FormField>
        ))}
        {TUNNEL_NUMBER_FIELDS.map(({ key, label, constraint }) => (
          <FormField key={key} label={label} constraintText={constraint} errorText={errors[key]}>
            <Input
              value={draft[key]}
              inputMode="numeric"
              onChange={({ detail }) => update({ [key]: detail.value })}
            />
          </FormField>
        ))}
        <FormField label="DPD timeout action">
          <Select
            options={DPD_TIMEOUT_ACTIONS}
            selectedOption={
              DPD_TIMEOUT_ACTIONS.find(({ value }) => value === draft.dpdTimeoutAction) ?? null
            }
            onChange={({ detail }) =>
              update({ dpdTimeoutAction: detail.selectedOption.value ?? draft.dpdTimeoutAction })
            }
          />
        </FormField>
        <FormField label="Startup action">
          <Select
            options={STARTUP_ACTIONS}
            selectedOption={
              STARTUP_ACTIONS.find(({ value }) => value === draft.startupAction) ?? null
            }
            onChange={({ detail }) =>
              update({ startupAction: detail.selectedOption.value ?? draft.startupAction })
            }
          />
        </FormField>
      </ColumnLayout>
      <FormField label="Tunnel endpoint lifecycle">
        <Checkbox
          checked={draft.enableLifecycleControl}
          description="AWS announces the replacement of a tunnel endpoint, and you choose when it runs."
          onChange={({ detail }) => update({ enableLifecycleControl: detail.checked })}
        >
          Turn on
        </Checkbox>
      </FormField>
      {TUNNEL_LOG_FIELDS.map(({ key, label, description }) => (
        <TunnelLogFields
          key={key}
          label={label}
          description={description}
          controlId={`tunnel-${tunnelNumber}-${key}`}
          log={draft[key]}
          errorText={errors[key]}
          onChange={(log) => update({ [key]: log })}
        />
      ))}
    </SpaceBetween>
  );
}
