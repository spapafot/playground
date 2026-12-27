import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type ReactNode, useState } from 'react';

import { FormModal } from '../../../../components/FormModal';
import type { FailureMessage } from '../../../../shell/notifications';
import {
  ANY_SOURCE,
  applicationOf,
  CUSTOM_APPLICATION_ID,
  FIREWALL_APPLICATIONS,
  type FirewallFamily,
  type FirewallRow,
  formatPorts,
  formatProtocol,
  isValidSource,
  parsePortRange,
} from './firewall-rules';

const CUSTOM_PROTOCOLS = [
  { value: 'tcp', label: 'TCP' },
  { value: 'udp', label: 'UDP' },
] as const;

/** The entry of a stored rule that is neither a preset nor a TCP or UDP one, such as other ICMP. */
const STORED_APPLICATION_ID = 'stored';

interface FirewallRuleModalProps {
  family: FirewallFamily;
  /** The row being edited, or null to add one. */
  row: FirewallRow | null;
  isSaving: boolean;
  error?: FailureMessage;
  /** Stands above the buttons once the rule was changed elsewhere. */
  changedAlert: ReactNode;
  onDismiss: () => void;
  onSave: (row: FirewallRow) => void;
}

interface Draft {
  applicationId: string;
  protocol: 'tcp' | 'udp';
  portRange: string;
  isRestricted: boolean;
  sourcesText: string;
}

function isCustomIcmp(row: FirewallRow): boolean {
  return (
    applicationOf(row).id === CUSTOM_APPLICATION_ID &&
    !CUSTOM_PROTOCOLS.some(({ value }) => value === row.protocol)
  );
}

function toDraft(row: FirewallRow | null, family: FirewallFamily): Draft {
  if (!row) {
    return {
      applicationId: CUSTOM_APPLICATION_ID,
      protocol: 'tcp',
      portRange: '',
      isRestricted: false,
      sourcesText: '',
    };
  }
  const isAnywhere = row.sources.includes(ANY_SOURCE[family]);
  return {
    applicationId: isCustomIcmp(row) ? STORED_APPLICATION_ID : applicationOf(row).id,
    protocol: row.protocol === 'udp' ? 'udp' : 'tcp',
    portRange: row.fromPort === row.toPort ? String(row.fromPort) : `${row.fromPort}-${row.toPort}`,
    isRestricted: !isAnywhere,
    sourcesText: isAnywhere ? '' : row.sources.join('\n'),
  };
}

function sourceLines(text: string): string[] {
  return text
    .split(/[\s,]+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * "Add rule" and "Edit rule" for one firewall table (built without a capture): an application
 * preset or a custom TCP / UDP port range, open to anyone or to the listed addresses.
 */
export function FirewallRuleModal({
  family,
  row,
  isSaving,
  error,
  changedAlert,
  onDismiss,
  onSave,
}: FirewallRuleModalProps) {
  const [opened] = useState<Draft>(() => toDraft(row, family));
  const [draft, setDraft] = useState(opened);
  const [isSubmitted, setSubmitted] = useState(false);
  const applications = FIREWALL_APPLICATIONS.filter((application) =>
    application.families.includes(family),
  );
  const applicationOptions = applications.map((application) => ({
    value: application.id,
    label: application.label,
  }));
  if (row && isCustomIcmp(row)) {
    applicationOptions.push({
      value: STORED_APPLICATION_ID,
      label: `${formatProtocol(row.protocol)}: ${formatPorts(row)}`,
    });
  }
  const isCustom = draft.applicationId === CUSTOM_APPLICATION_ID;
  const ports = isCustom ? parsePortRange(draft.portRange) : null;
  const hasSameSources =
    draft.isRestricted === opened.isRestricted && draft.sourcesText === opened.sourcesText;
  const sources =
    row && hasSameSources
      ? row.sources
      : draft.isRestricted
        ? sourceLines(draft.sourcesText)
        : [ANY_SOURCE[family]];
  // A stored source works already, so it does not block another change
  const invalidSource = sources.find(
    (source) => !isValidSource(source, family) && !row?.sources.includes(source),
  );
  // An edit keeps the console's browser SSH alias; it has no field here
  const aliases = row?.aliases ?? [];
  const portError =
    isCustom && !ports ? 'Enter a port or a range from 0 to 65535, such as 8000-8100.' : null;
  const sourceError = !draft.isRestricted
    ? null
    : sources.length === 0 && aliases.length === 0
      ? 'Enter at least one address.'
      : invalidSource
        ? `${invalidSource} is not a valid ${family === 'ipv4' ? 'IPv4' : 'IPv6'} address or CIDR block.`
        : null;
  const familyLabel = family === 'ipv4' ? 'IPv4' : 'IPv6';

  function change(changes: Partial<Draft>): void {
    setDraft((current) => ({ ...current, ...changes }));
  }

  function save(): void {
    setSubmitted(true);
    if (portError || sourceError) return;
    const application =
      draft.applicationId === STORED_APPLICATION_ID
        ? row
        : applications.find((candidate) => candidate.id === draft.applicationId);
    if (!application) return;
    onSave({
      protocol: isCustom ? draft.protocol : application.protocol,
      fromPort: isCustom && ports ? ports[0] : application.fromPort,
      toPort: isCustom && ports ? ports[1] : application.toPort,
      sources,
      aliases,
    });
  }

  return (
    <FormModal
      header={row ? 'Edit rule' : 'Add rule'}
      saveLabel="Save"
      saving={isSaving}
      error={error}
      onSave={save}
      onDismiss={onDismiss}
    >
      <SpaceBetween size="m">
        <FormField label="Application">
          <Select
            selectedOption={
              applicationOptions.find((option) => option.value === draft.applicationId) ?? null
            }
            onChange={({ detail }) => change({ applicationId: detail.selectedOption.value ?? '' })}
            options={applicationOptions}
            ariaLabel="Application"
          />
        </FormField>
        {isCustom && (
          <SpaceBetween size="m">
            <FormField label="Protocol">
              <Select
                selectedOption={
                  CUSTOM_PROTOCOLS.find((option) => option.value === draft.protocol) ?? null
                }
                onChange={({ detail }) =>
                  change({ protocol: detail.selectedOption.value === 'udp' ? 'udp' : 'tcp' })
                }
                options={[...CUSTOM_PROTOCOLS]}
                ariaLabel="Protocol"
              />
            </FormField>
            <FormField
              label="Port or range"
              constraintText="A port such as 8080, or a range such as 8000-8100."
              errorText={isSubmitted ? portError : null}
            >
              <Input
                value={draft.portRange}
                onChange={({ detail }) => change({ portRange: detail.value })}
                ariaLabel="Port or range"
              />
            </FormField>
          </SpaceBetween>
        )}
        <Checkbox
          checked={draft.isRestricted}
          onChange={({ detail }) => change({ isRestricted: detail.checked })}
          description={`Without a restriction, any ${familyLabel} address can connect.`}
        >
          Restrict to IP address
        </Checkbox>
        {draft.isRestricted && (
          <FormField
            label="Source IP addresses"
            description={`One ${familyLabel} address or CIDR block per line.`}
            errorText={isSubmitted ? sourceError : null}
          >
            <Textarea
              value={draft.sourcesText}
              onChange={({ detail }) => change({ sourcesText: detail.value })}
              ariaLabel="Source IP addresses"
              placeholder={family === 'ipv4' ? '192.0.2.0/24' : '2001:db8::/32'}
              rows={3}
            />
          </FormField>
        )}
        {changedAlert}
      </SpaceBetween>
    </FormModal>
  );
}
