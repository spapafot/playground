import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { KmsKeyField } from '../../../components/KmsKeyField';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { toTagMap, type TagDraft } from '../../../utils/tags';
import { validateLambdaTags } from '../lambda-tags';
import { ExecutionRolePicker } from '../components/ExecutionRolePicker';
import { lambdaPaths } from '../lambda-paths';
import { VpcFields } from '../settings/VpcFields';
import { validateVpcSelection } from '../settings/vpc-selection';
import { useCreateCapacityProvider } from './capacity-providers-api';
import {
  NEW_PROVIDER,
  toCreateInput,
  validateProvider,
  type InstanceTypeRule,
  type ProviderDraft,
  type ProviderErrors,
} from './provider-form';
import { ScalingFields } from './ScalingFields';
import { validateScaling } from './scaling-form';

const ROLE_OPTIONS = [
  {
    value: 'create',
    label: 'Create a new role',
    description: 'Lambda can manage EC2 instances for this capacity provider with the new role.',
  },
  { value: 'existing', label: 'Use an existing role' },
];
const ARCHITECTURES = [
  { value: 'x86_64', label: 'x86_64' },
  { value: 'arm64', label: 'arm64' },
];
const INSTANCE_TYPE_RULES = [
  {
    value: 'any',
    label: 'Let Lambda choose',
    description: 'Lambda picks the best instance types.',
  },
  { value: 'allowed', label: 'Allow only specific instance types' },
  { value: 'excluded', label: 'Exclude specific instance types' },
];

interface FieldsProps {
  draft: ProviderDraft;
  errors: ProviderErrors;
  onChange: (changes: Partial<ProviderDraft>) => void;
}

function OperatorRoleContainer({ draft, errors, onChange }: FieldsProps) {
  return (
    <Container header={<Header variant="h2">Permissions</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Capacity provider operator role"
          description="Lambda assumes this role to start, manage and stop the EC2 instances."
        >
          <RadioGroup
            ariaLabel="Capacity provider operator role"
            value={draft.usesExistingRole ? 'existing' : 'create'}
            items={ROLE_OPTIONS}
            onChange={({ detail }) => onChange({ usesExistingRole: detail.value === 'existing' })}
          />
        </FormField>
        {draft.usesExistingRole && (
          <ExecutionRolePicker
            roleArn={draft.roleArn}
            onChange={(roleArn) => onChange({ roleArn })}
            errorText={errors.roleArn}
            description="The role must trust Lambda and allow it to manage EC2 instances."
          />
        )}
      </SpaceBetween>
    </Container>
  );
}

function InstanceFields({ draft, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Architecture">
        <RadioGroup
          ariaLabel="Architecture"
          value={draft.architecture}
          items={ARCHITECTURES}
          onChange={({ detail }) =>
            onChange({ architecture: detail.value === 'arm64' ? 'arm64' : 'x86_64' })
          }
        />
      </FormField>
      <FormField label="Instance types">
        <RadioGroup
          ariaLabel="Instance types"
          value={draft.instanceTypeRule}
          items={INSTANCE_TYPE_RULES}
          onChange={({ detail }) =>
            onChange({ instanceTypeRule: detail.value as InstanceTypeRule })
          }
        />
      </FormField>
      {draft.instanceTypeRule !== 'any' && (
        <FormField
          label={
            draft.instanceTypeRule === 'allowed'
              ? 'Allowed instance types'
              : 'Excluded instance types'
          }
          constraintText="Separate the types with commas. Use * as a wildcard, for example m8g.*."
          errorText={errors.instanceTypes}
        >
          <Input
            value={draft.instanceTypes}
            onChange={({ detail }) => onChange({ instanceTypes: detail.value })}
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

function EncryptionFields({ draft, errors, onChange }: FieldsProps) {
  return (
    <SpaceBetween size="s">
      <Checkbox
        checked={draft.usesCustomKey}
        description="By default, Lambda encrypts the instance storage with an AWS managed key."
        onChange={({ detail }) => onChange({ usesCustomKey: detail.checked })}
      >
        Use a customer managed key
      </Checkbox>
      {draft.usesCustomKey && (
        <KmsKeyField
          value={draft.kmsKeyArn}
          errorText={errors.kmsKeyArn}
          onChange={(kmsKeyArn) => onChange({ kmsKeyArn })}
        />
      )}
    </SpaceBetween>
  );
}

function hasErrors(errors: object): boolean {
  return Object.values(errors).some((error) => error !== undefined && error !== null);
}

export function CreateCapacityProviderPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createProvider = useCreateCapacityProvider();
  const [draft, setDraft] = useState(NEW_PROVIDER);
  const [tags, setTags] = useState<TagDraft[]>([]);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateProvider(draft);
  const vpcErrors = { ...validateVpcSelection(draft.vpc), vpcId: errors.vpcId };
  const scalingErrors = validateScaling(draft.scaling);
  const tagErrors = validateLambdaTags(tags);
  const shownErrors = isSubmitted ? errors : {};
  const change = (changes: Partial<ProviderDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if ([errors, vpcErrors, scalingErrors, tagErrors].some(hasErrors)) return;
    createProvider.mutate(toCreateInput(draft, toTagMap(tags)), {
      onSuccess: () => {
        notify({ type: 'success', content: `The capacity provider ${draft.name} was created.` });
        navigate(lambdaPaths.capacityProvider(draft.name));
      },
      onError: (error) => reportError(error, 'Failed to create the capacity provider'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="Run your functions on EC2 instances in your VPC that Lambda manages for you."
          >
            Create capacity provider
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create capacity provider"
            isSubmitting={createProvider.isPending}
            onCancel={() => navigate(lambdaPaths.capacityProviders)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Capacity provider settings</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText="Up to 140 letters, numbers, hyphens and underscores."
                errorText={shownErrors.name}
              >
                <Input
                  value={draft.name}
                  ariaLabel="Name"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <VpcFields
                value={draft.vpc}
                errors={isSubmitted ? vpcErrors : {}}
                description="Choose the VPC for the instances of the capacity provider."
                onChange={(vpc) => change({ vpc })}
                isRequired
              />
            </SpaceBetween>
          </Container>
          <OperatorRoleContainer draft={draft} errors={shownErrors} onChange={change} />
          <ExpandableSection variant="container" headerText="Instance requirements" defaultExpanded>
            <InstanceFields draft={draft} errors={shownErrors} onChange={change} />
          </ExpandableSection>
          <ExpandableSection variant="container" headerText="Auto scaling" defaultExpanded>
            <ScalingFields
              value={draft.scaling}
              errors={isSubmitted ? scalingErrors : {}}
              onChange={(scaling) => change({ scaling })}
            />
          </ExpandableSection>
          <ExpandableSection variant="container" headerText="Encryption" defaultExpanded>
            <EncryptionFields draft={draft} errors={shownErrors} onChange={change} />
          </ExpandableSection>
          <Container header={<Header variant="h2">Tags</Header>}>
            <TagsEditor
              tags={tags}
              onChange={setTags}
              keyErrors={isSubmitted ? tagErrors : undefined}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
