import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState } from 'react';

import {
  ANY_SOURCE,
  applicationOf,
  CUSTOM_APPLICATION_ID,
  FIREWALL_APPLICATIONS,
  type FirewallFamily,
  type FirewallRow,
  isValidSource,
  parsePortRange,
} from './firewall-rules';

const CUSTOM_PROTOCOLS = [
  { value: 'tcp', label: 'TCP' },
  { value: 'udp', label: 'UDP' },
] as const;

interface FirewallRuleModalProps {
  family: FirewallFamily;
  /** The row being edited, or null to add one. */
  row: FirewallRow | null;
  isSaving: boolean;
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
  const application = applicationOf(row);
  const isAnywhere = row.sources.includes(ANY_SOURCE[family]);
  return {
    applicationId: application.id,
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
  onDismiss,
  onSave,
}: FirewallRuleModalProps) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(row, family));
  const [isSubmitted, setSubmitted] = useState(false);
  const applications = FIREWALL_APPLICATIONS.filter((application) =>
    application.families.includes(family),
  );
  const applicationOptions = applications.map((application) => ({
    value: application.id,
    label: application.label,
  }));
  const isCustom = draft.applicationId === CUSTOM_APPLICATION_ID;
  const ports = isCustom ? parsePortRange(draft.portRange) : null;
  const sources = draft.isRestricted ? sourceLines(draft.sourcesText) : [ANY_SOURCE[family]];
  const invalidSource = sources.find((source) => !isValidSource(source, family));
  const portError =
    isCustom && !ports ? 'Enter a port or a range from 0 to 65535, such as 8000-8100.' : null;
  const sourceError = !draft.isRestricted
    ? null
    : sources.length === 0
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
    const application = applications.find((candidate) => candidate.id === draft.applicationId);
    if (!application) return;
    onSave({
      protocol: isCustom ? draft.protocol : application.protocol,
      fromPort: isCustom && ports ? ports[0] : application.fromPort,
      toPort: isCustom && ports ? ports[1] : application.toPort,
      sources,
      // An edit keeps the console's browser SSH alias; it has no field here
      aliases: row?.aliases ?? [],
    });
  }

  return (
    <Modal
      visible
      header={row ? 'Edit rule' : 'Add rule'}
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" loading={isSaving} onClick={save}>
              Save
            </Button>
          </SpaceBetween>
        </Box>
      }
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
      </SpaceBetween>
    </Modal>
  );
}
