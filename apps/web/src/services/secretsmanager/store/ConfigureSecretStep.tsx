import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Link from '@cloudscape-design/components/link';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { type Dispatch, type SetStateAction, useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { TagsEditor } from '../../../components/TagsEditor';
import { ReplicaRegionsEditor, SingleRegionAlert } from '../components/ReplicaRegionsEditor';
import { ResourcePermissionsContainer } from '../components/ResourcePermissionsContainer';
import type { PolicyEdit } from '../policy-edit';
import {
  type ConfigureErrors,
  MAX_DESCRIPTION_LENGTH,
  NAME_CONSTRAINT,
  type StoreSecretForm,
} from './store-secret-model';

const REPLICATION_DOCUMENTATION_URL =
  'https://docs.aws.amazon.com/secretsmanager/latest/userguide/create-manage-multi-region-secrets.html';

interface ConfigureSecretStepProps {
  form: StoreSecretForm;
  /** Null until the user tried to leave the step. */
  errors: ConfigureErrors | null;
  onChange: (changes: Partial<StoreSecretForm>) => void;
  onPolicyEditChange: Dispatch<SetStateAction<PolicyEdit | null>>;
}

export function ConfigureSecretStep({
  form,
  errors,
  onChange,
  onPolicyEditChange,
}: ConfigureSecretStepProps) {
  // Coming back to the step keeps the Regions in view, and an error in them is never hidden
  const [isReplicationOpen, setIsReplicationOpen] = useState(form.replicas.length > 0);
  const hasReplicaErrors = errors?.replicas.some(Boolean) ?? false;
  const tagKeyErrors = Object.fromEntries(
    (errors?.tagKeys ?? []).map((error, index) => [index, error]),
  );

  return (
    <SpaceBetween size="l">
      <Container
        header={
          <Header variant="h2" info={<InfoLink topic="Secret name and description" />}>
            Secret name and description
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Secret name"
            description="A descriptive name that helps you find your secret later."
            constraintText={NAME_CONSTRAINT}
            errorText={errors?.name}
          >
            <Input
              value={form.name}
              placeholder="prod/AppBeta/Mysql"
              invalid={errors?.name !== undefined}
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            label={
              <>
                Description - <i>optional</i>
              </>
            }
            constraintText={`Maximum ${MAX_DESCRIPTION_LENGTH} characters.`}
            errorText={errors?.description}
          >
            <Textarea
              value={form.description}
              placeholder="Access to MYSQL prod database for my AppBeta"
              ariaLabel="Description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2">
            Tags - <i>optional</i>
          </Header>
        }
      >
        <TagsEditor
          tags={form.tags}
          keyErrors={tagKeyErrors}
          empty="No tags associated with the secret."
          addButtonText="Add"
          onChange={(tags) => onChange({ tags })}
        />
      </Container>
      <ResourcePermissionsContainer
        policy={form.policy}
        edit={form.policyEdit}
        onEditChange={onPolicyEditChange}
        showsUnsavedError={errors?.hasUnsavedPolicy}
        onSave={(policy) => onChange({ policy })}
        onRemove={() => onChange({ policy: null })}
        removeLabel="Remove"
      />
      <ExpandableSection
        variant="container"
        headerText={
          <>
            Replicate secret - <i>optional</i>
          </>
        }
        headerDescription="Create read-only replicas of your secret in other Regions. Replica secrets incur a charge."
        expanded={isReplicationOpen || hasReplicaErrors}
        onChange={({ detail }) => setIsReplicationOpen(detail.expanded)}
      >
        <SpaceBetween size="l">
          <Box variant="p">
            <Link external href={REPLICATION_DOCUMENTATION_URL}>
              Learn more in the User Guide.
            </Link>
          </Box>
          <SingleRegionAlert />
          <FormField
            label="Choose a Region to create a read-only replica of your secret."
            info={<InfoLink topic="Replicate secret" />}
            description="Replica secrets contain the same secret value and metadata."
            stretch
          >
            <ReplicaRegionsEditor
              rows={form.replicas}
              showErrors={errors !== null}
              onChange={(replicas) => onChange({ replicas })}
            />
          </FormField>
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}
