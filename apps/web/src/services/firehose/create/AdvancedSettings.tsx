import Box from '@cloudscape-design/components/box';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { serviceRoleError } from '../../../components/service-role';
import { ServiceRoleField } from '../../../components/ServiceRoleField';
import { TagsEditor } from '../../../components/TagsEditor';
import { resourceNameFromArn } from '../../resource-pages';
import { EncryptionFields } from '../fields/EncryptionFields';
import { ErrorLoggingField } from '../fields/ErrorLoggingField';
import { FIREHOSE_SERVICE_ID } from '../firehose-queries';
import { proposedRoleName, type ReadyDraft, roleOf, type StreamDraft } from './stream-draft';

export const FIREHOSE_PRINCIPAL = 'firehose.amazonaws.com';
export const SERVICE_ACCESS_DESCRIPTION =
  'Amazon Data Firehose uses this IAM role for all the permissions that the Firehose stream needs. To specify different roles for the different permissions, use the API or the CLI.';

interface AdvancedSettingsProps {
  draft: ReadyDraft;
  encryptionError?: string;
  tagErrors: readonly (string | null)[];
  showErrors: boolean;
  onChange: (changes: Partial<StreamDraft>) => void;
}

/** What the closed section has, for example "Server-side encryption not enabled; [...]; no tags." */
function summarize(draft: ReadyDraft): string {
  const role = roleOf(draft);
  const roleName = role.mode === 'new' ? role.roleName : resourceNameFromArn(role.roleArn ?? '');
  const tagCount = draft.tags.length;
  return [
    ...(draft.source === 'DirectPut'
      ? [`Server-side encryption ${draft.encryption.isEnabled ? 'enabled' : 'not enabled'}`]
      : []),
    `error logging ${draft.hasErrorLogging ? 'enabled' : 'not enabled'}`,
    roleName ? `IAM role ${roleName}` : 'no IAM role',
    tagCount === 0 ? 'no tags' : `${tagCount} tag${tagCount === 1 ? '' : 's'}`,
  ]
    .join('; ')
    .replace(/^./, (first) => first.toUpperCase())
    .concat('.');
}

export function AdvancedSettings({
  draft,
  encryptionError,
  tagErrors,
  showErrors,
  onChange,
}: AdvancedSettingsProps) {
  const [isOpen, setIsOpen] = useState(false);
  const role = roleOf(draft);
  const proposedName = proposedRoleName(draft);
  const roleError = showErrors ? serviceRoleError(role) : null;
  const hasTagError = showErrors && tagErrors.some(Boolean);

  return (
    <ExpandableSection
      variant="container"
      headerText="Advanced settings"
      headerDescription={summarize(draft)}
      // An error must not hide in a closed section
      expanded={isOpen || Boolean(encryptionError ?? roleError) || hasTagError}
      onChange={({ detail }) => setIsOpen(detail.expanded)}
    >
      <SpaceBetween size="l">
        {draft.source === 'DirectPut' ? (
          <EncryptionFields
            values={draft.encryption}
            errorText={encryptionError}
            info={<InfoLink topic="Server-side encryption" />}
            onChange={(changes) => onChange({ encryption: { ...draft.encryption, ...changes } })}
          />
        ) : (
          <div>
            <Box variant="awsui-key-label">Server-side encryption (SSE)</Box>
            <Box variant="small" color="text-body-secondary">
              Amazon Data Firehose does not support SSE for Firehose stream with Kinesis data stream
              source as no data is stored at rest. Go to the Kinesis console and enable SSE for data
              at rest on the selected Kinesis data stream. If you choose Direct PUT for your
              Firehose stream, you can enable SSE on the Firehose stream directly.
            </Box>
          </div>
        )}
        <ErrorLoggingField
          value={draft.hasErrorLogging}
          info={<InfoLink topic="Amazon CloudWatch error logging" />}
          onChange={(hasErrorLogging) => onChange({ hasErrorLogging })}
        />
        <FormField
          label="Service access"
          info={<InfoLink topic="Service access" />}
          description={SERVICE_ACCESS_DESCRIPTION}
          stretch
        >
          <ServiceRoleField
            value={role}
            defaultRoleName={proposedName}
            serviceId={FIREHOSE_SERVICE_ID}
            servicePrincipal={FIREHOSE_PRINCIPAL}
            errorText={roleError}
            onChange={(choice) => {
              const isProposed = choice.mode === 'new' && choice.roleName === proposedName;
              onChange({ role: isProposed ? null : choice });
            }}
          />
        </FormField>
        <FormField
          label="Tags"
          info={<InfoLink topic="Tags" />}
          description="You can add tags to organize your AWS resources, track costs, and control access."
          stretch
        >
          <TagsEditor
            tags={draft.tags}
            keyErrors={showErrors ? tagErrors : []}
            onChange={(tags) => onChange({ tags })}
          />
        </FormField>
      </SpaceBetween>
    </ExpandableSection>
  );
}
