import Alert from '@cloudscape-design/components/alert';
import Autosuggest from '@cloudscape-design/components/autosuggest';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Link from '@cloudscape-design/components/link';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useMemo, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { TagsEditor } from '../../../components/TagsEditor';
import { useNotifications } from '../../../shell/notifications';
import { MAX_TAG_COUNT, type TagDraft, toTagMap, validateTags } from '../../../utils/tags';
import { dataTypesFor, TEXT_DATA_TYPE } from '../data-types';
import { parameterFolders } from '../list/parameters-filter';
import { EMPTY_POLICIES, toAwsPolicies } from '../parameter-policies';
import {
  type ParameterSettings,
  refusedField,
  validateName,
  validateSettings,
} from '../parameter-validation';
import { ssmPaths } from '../ssm-paths';
import { useCreateParameter, useParameters, useParameterStoreSettings } from '../ssm-queries';
import type { CreateParameterInput, ParameterTier, ParameterType } from '../ssm-types';
import { HierarchyHint } from './HierarchyHint';
import { DEFAULT_KEY_ID } from './KeyField';
import { OptionalLabel } from './OptionalLabel';
import { ParameterDetailsContainer } from './ParameterDetailsContainer';
import { PoliciesContainer } from './PoliciesContainer';

const SECRETS_MANAGER_URL =
  'https://docs.aws.amazon.com/secretsmanager/latest/userguide/intro.html';
const TYPE_ITEMS: { value: ParameterType; label: string; description: string }[] = [
  { value: 'String', label: 'String', description: 'Any string value.' },
  { value: 'StringList', label: 'StringList', description: 'Separate strings using commas.' },
  {
    value: 'SecureString',
    label: 'SecureString',
    // The console adds "or another account", which the emulator does not have
    description: 'Encrypt sensitive data using KMS keys from your account.',
  },
];

interface NewParameter extends ParameterSettings {
  name: string;
  type: ParameterType;
  tags: TagDraft[];
}

function emptyParameter(tier: ParameterTier): NewParameter {
  return {
    name: '',
    description: '',
    tier,
    type: 'String',
    dataType: TEXT_DATA_TYPE,
    keyId: DEFAULT_KEY_ID,
    value: '',
    allowedPattern: '',
    policies: EMPTY_POLICIES,
    tags: [],
  };
}

function toInput(parameter: NewParameter): CreateParameterInput {
  const { name, type, value, tier, dataType, description, allowedPattern, tags } = parameter;
  const policies =
    tier === 'Advanced' && parameter.policies ? toAwsPolicies(parameter.policies) : [];
  return {
    name,
    type,
    value,
    tier,
    dataType,
    ...(description && { description }),
    ...(type === 'SecureString' && { keyId: parameter.keyId.trim() }),
    ...(allowedPattern && { allowedPattern }),
    ...(policies.length > 0 && { policies }),
    ...(tags.length > 0 && { tags: toTagMap(tags) }),
  };
}

function tagsInfo(remaining: number): string {
  const more = remaining < MAX_TAG_COUNT ? ' more' : '';
  return `You can add up to ${remaining}${more} tag${remaining === 1 ? '' : 's'}.`;
}

function NameField(props: { value: string; errorText?: string; onChange: (name: string) => void }) {
  const { data: parameters } = useParameters([]);
  const folders = useMemo(
    () => parameterFolders((parameters ?? []).map(({ name }) => name)),
    [parameters],
  );
  return (
    <FormField label="Name" constraintText={<HierarchyHint />} errorText={props.errorText} stretch>
      <Autosuggest
        value={props.value}
        options={folders.map((folder) => ({ value: folder }))}
        placeholder="Enter a parameter name or path"
        enteredTextLabel={(text) => `Use: "${text}"`}
        ariaLabel="Name"
        onChange={({ detail }) => props.onChange(detail.value)}
      />
    </FormField>
  );
}

function CreateParameterForm({ defaultTier }: { defaultTier: ParameterTier }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createParameter = useCreateParameter();
  const formRef = useRef<HTMLFormElement>(null);
  const [parameter, setParameter] = useState(() => emptyParameter(defaultTier));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isSecure = parameter.type === 'SecureString';

  const nameError = validateName(parameter.name);
  const settingsErrors = validateSettings(parameter, parameter.type);
  const tagErrors = validateTags(parameter.tags);
  const isValid =
    !nameError &&
    Object.keys(settingsErrors).length === 0 &&
    tagErrors.every((error) => error === null);
  const refused = refusedField(createParameter.error);
  const errors = hasSubmitted ? { ...refused, ...settingsErrors } : {};
  const isRefusalAtField = Object.keys(refused).length > 0;

  function change(changes: Partial<NewParameter>): void {
    // What was refused may be gone with this change
    if (createParameter.isError) createParameter.reset();
    setParameter((current) => ({ ...current, ...changes }));
  }

  function changeType(type: ParameterType): void {
    const keepsDataType = dataTypesFor(type).includes(parameter.dataType);
    change({ type, ...(!keepsDataType && { dataType: TEXT_DATA_TYPE }) });
  }

  function focusError(): void {
    if (formRef.current) focusInvalidField(formRef.current);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (!isValid) {
      focusError();
      return;
    }
    createParameter.mutate(toInput(parameter), {
      onSuccess: ({ name }) => {
        notify({ type: 'success', content: `Parameter ${name} was created.` });
        navigate(ssmPaths.parameters);
      },
      onError: focusError,
    });
  }

  return (
    <form ref={formRef} onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Create parameter</Header>}
        errorText={isRefusalAtField ? undefined : createParameter.error?.message}
        actions={
          <FormActions
            submitLabel="Create parameter"
            isSubmitting={createParameter.isPending}
            onCancel={() => navigate(ssmPaths.parameters)}
          />
        }
      >
        <SpaceBetween size="l">
          <ParameterDetailsContainer
            nameField={
              <NameField
                value={parameter.name}
                errorText={hasSubmitted ? (nameError ?? refused.name) : undefined}
                onChange={(name) => change({ name })}
              />
            }
            typeField={
              <SpaceBetween size="l">
                <FormField label="Type" stretch>
                  <RadioGroup
                    value={parameter.type}
                    items={TYPE_ITEMS}
                    onChange={({ detail }) => changeType(detail.value as ParameterType)}
                  />
                </FormField>
                {isSecure && (
                  <Alert
                    type="info"
                    header="Use SecureString for configuration values that require encryption such as service endpoints and account identifiers."
                  >
                    For secrets such as database credentials, API keys, or tokens, we recommend AWS
                    Secrets Manager, which provides purpose built security controls including
                    automatic rotation and cross-region replication.
                    <br />
                    <Link external variant="primary" href={SECRETS_MANAGER_URL}>
                      Learn more
                    </Link>
                  </Alert>
                )}
              </SpaceBetween>
            }
            isSecure={isSecure}
            dataTypes={dataTypesFor(parameter.type)}
            values={parameter}
            errors={errors}
            onChange={change}
          />
          {parameter.tier === 'Advanced' && (
            <PoliciesContainer
              value={parameter.policies}
              errors={errors.policies}
              onChange={(policies) => change({ policies })}
            />
          )}
          <Container
            header={
              <Header
                variant="h2"
                description="You can use tags to organize and restrict access to your parameter."
              >
                <OptionalLabel>Tags</OptionalLabel>
              </Header>
            }
          >
            <TagsEditor
              tags={parameter.tags}
              addButtonText="Add tag"
              additionalInfo={tagsInfo}
              keyErrors={hasSubmitted ? tagErrors : undefined}
              onChange={(tags) => change({ tags })}
            />
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CreateParameterPage() {
  const { data: settings, isPending } = useParameterStoreSettings();
  if (isPending) return <LoadingState text="Loading settings" />;
  // Without the setting the form starts like a new account
  return (
    <CreateParameterForm
      defaultTier={settings?.defaultTier === 'Advanced' ? 'Advanced' : 'Standard'}
    />
  );
}
