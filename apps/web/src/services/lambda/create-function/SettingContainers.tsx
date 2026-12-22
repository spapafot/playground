import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { ReactNode } from 'react';

import { KmsKeyField } from '../../../components/KmsKeyField';
import { TagsEditor } from '../../../components/TagsEditor';
import { CapacityProviderSelect } from '../capacity-providers/CapacityProviderSelect';
import { CodeSigningConfigSelect } from '../code-signing/CodeSigningConfigSelect';
import { ExecutionRolePicker } from '../components/ExecutionRolePicker';
import { FunctionUrlFields } from '../configuration/FunctionUrlFields';
import { VpcFields } from '../settings/VpcFields';
import {
  isSettingOn,
  type FunctionDraft,
  type FunctionErrors,
  type SettingId,
} from './create-function-form';
import { DurableFields } from './DurableFields';

interface SettingContainersProps {
  draft: FunctionDraft;
  errors: FunctionErrors;
  onChange: (changes: Partial<FunctionDraft>) => void;
}

interface SettingContainer {
  id: SettingId;
  title: string;
  description?: string;
  content: ReactNode;
}

/** The fields of every setting that is on, one container each. */
export function SettingContainers({ draft, errors, onChange }: SettingContainersProps) {
  const containers: SettingContainer[] = [
    {
      id: 'durable',
      title: 'Durable execution',
      description: 'Lambda saves the result of each step, so an execution can wait and resume.',
      content: (
        <DurableFields
          value={draft.durable}
          errors={errors.durable}
          onChange={(durable) => onChange({ durable })}
        />
      ),
    },
    {
      id: 'capacityProvider',
      title: 'EC2 capacity provider',
      content: (
        <SpaceBetween size="m">
          <CapacityProviderSelect
            value={draft.capacityProviderArn}
            architecture={isSettingOn(draft, 'arm64') ? 'arm64' : 'x86_64'}
            errorText={errors.capacityProviderArn}
            onChange={(capacityProviderArn) => onChange({ capacityProviderArn })}
          />
          <Alert type="info">
            The function gets 2048 MB of memory. Publish a version before you invoke it: only
            published versions run on a capacity provider.
          </Alert>
        </SpaceBetween>
      ),
    },
    {
      id: 'customRole',
      title: 'Configure custom execution role',
      description: 'Choose an existing execution role or create a new one.',
      content: (
        <ExecutionRolePicker
          roleArn={draft.roleArn}
          errorText={errors.roleArn}
          onChange={(roleArn) => onChange({ roleArn })}
        />
      ),
    },
    {
      id: 'functionUrl',
      title: 'Function URL',
      content: (
        <FunctionUrlFields
          hasCorsSettings={false}
          value={draft.functionUrl}
          onChange={(functionUrl) => onChange({ functionUrl })}
        />
      ),
    },
    {
      id: 'vpc',
      title: 'VPC',
      content: (
        <VpcFields
          value={draft.vpc}
          errors={errors.vpc}
          onChange={(vpc) => onChange({ vpc })}
          isRequired
        />
      ),
    },
    {
      id: 'codeSigning',
      title: 'Code signing',
      content: (
        <CodeSigningConfigSelect
          value={draft.codeSigningConfigArn}
          errorText={errors.codeSigningConfigArn}
          onChange={(codeSigningConfigArn) => onChange({ codeSigningConfigArn })}
        />
      ),
    },
    {
      id: 'kms',
      title: 'Encryption with AWS KMS',
      content: (
        <KmsKeyField
          value={draft.kmsKeyArn}
          errorText={errors.kmsKeyArn}
          onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
        />
      ),
    },
    {
      id: 'tags',
      title: 'Tags',
      content: (
        <TagsEditor
          tags={draft.tags}
          keyErrors={errors.tags}
          onChange={(tags) => onChange({ tags })}
        />
      ),
    },
  ];
  const shownContainers = containers.filter(({ id }) => isSettingOn(draft, id));
  if (shownContainers.length === 0) return null;
  return (
    <SpaceBetween size="l">
      {shownContainers.map(({ id, title, description, content }) => (
        <Container
          key={id}
          header={
            <Header variant="h2" description={description}>
              {title}
            </Header>
          }
        >
          {content}
        </Container>
      ))}
    </SpaceBetween>
  );
}
