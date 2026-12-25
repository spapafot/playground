import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { type FormEvent, type ReactNode, useState } from 'react';

import { DialogError } from '../../../../components/DialogError';
import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import type { FailureMessage } from '../../../../shell/notifications';
import { useUserPool } from '../../cognito-queries';
import { PROVIDER_TYPES, type ProviderType } from '../providers-types';
import { AttributeMappingEditor } from './AttributeMappingEditor';
import {
  hasProviderFormErrors,
  IDENTIFIER_CONSTRAINT,
  initialFormState,
  mappableAttributes,
  NO_FORM_ERRORS,
  PROVIDER_NAME_CONSTRAINT,
  type ProviderFormState,
  validateProviderChanges,
  validateProviderForm,
} from './identity-provider-form';
import { IdentifiersEditor } from './IdentifiersEditor';
import {
  isNamedProviderType,
  mappingHeader,
  PROVIDER_TYPE_LABELS,
  SETUP_HEADERS,
  TILE_DESCRIPTIONS,
} from './provider-options';
import {
  AppleProviderFields,
  OidcProviderFields,
  SamlProviderFields,
  SocialProviderFields,
} from './ProviderDetailsFields';

interface IdentityProviderFormProps {
  poolId: string;
  mode: 'create' | 'edit';
  /** What the fields start with. For an edit also what tells which ones the user changed. */
  initialState: ProviderFormState;
  /** For an edit: the provider as the form knows it, newer than what it was opened with. */
  storedState?: ProviderFormState;
  /** Social types the pool already has: Cognito allows one provider of each. */
  takenTypes?: readonly string[];
  isSubmitting: boolean;
  /** Errors the API gave, shown under their field. */
  nameError?: string;
  issuerError?: string;
  /** Why the last save was refused, when no field explains it. */
  failure?: FailureMessage;
  /** Shown above the buttons. */
  renderNotice?: (state: ProviderFormState) => ReactNode;
  /** `update` changes what the form shows, for a save that is refused. */
  onSubmit: (
    state: ProviderFormState,
    update: (changes: Partial<ProviderFormState>) => void,
  ) => void;
  onCancel: () => void;
}

function ProviderTypeTiles({
  value,
  takenTypes,
  onChange,
}: {
  value: ProviderType;
  takenTypes: readonly string[];
  onChange: (type: ProviderType) => void;
}) {
  return (
    <Tiles
      value={value}
      ariaLabel="Identity provider type"
      columns={3}
      items={PROVIDER_TYPES.map((type) => {
        const isTaken = !isNamedProviderType(type) && takenTypes.includes(type);
        return {
          value: type,
          label: PROVIDER_TYPE_LABELS[type],
          description: isTaken ? 'Already added to this user pool.' : TILE_DESCRIPTIONS[type],
          disabled: isTaken,
        };
      })}
      onChange={({ detail }) => onChange(detail.value as ProviderType)}
    />
  );
}

function TypeSpecificFields({
  state,
  errors,
  isEdit,
  onChange,
}: {
  state: ProviderFormState;
  errors: ReturnType<typeof validateProviderForm>;
  isEdit: boolean;
  onChange: (changes: Partial<ProviderFormState>) => void;
}) {
  const props = { state, errors, onChange };
  switch (state.providerType) {
    case 'Google':
    case 'Facebook':
    case 'LoginWithAmazon':
      return <SocialProviderFields {...props} />;
    case 'SignInWithApple':
      return <AppleProviderFields {...props} />;
    case 'OIDC':
      return <OidcProviderFields {...props} isEdit={isEdit} />;
    case 'SAML':
      return <SamlProviderFields {...props} />;
  }
}

/** Add identity provider and Edit identity provider (built without a capture). */
export function IdentityProviderForm({
  poolId,
  mode,
  initialState,
  storedState = initialState,
  takenTypes = [],
  isSubmitting,
  nameError,
  issuerError,
  failure,
  renderNotice,
  onSubmit,
  onCancel,
}: IdentityProviderFormProps) {
  const userPool = useUserPool(poolId);
  const [state, setState] = useState(initialState);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const isEdit = mode === 'edit';
  const formErrors = isEdit
    ? validateProviderChanges(initialState, state, storedState)
    : validateProviderForm(state);
  const validation = hasSubmitted ? formErrors : NO_FORM_ERRORS;
  const errors = {
    ...validation,
    providerName: validation.providerName ?? nameError,
    issuerUrl: validation.issuerUrl ?? issuerError,
  };
  const isNamed = isNamedProviderType(state.providerType);

  function update(changes: Partial<ProviderFormState>): void {
    setState((current) => ({ ...current, ...changes }));
  }

  function changeType(providerType: ProviderType): void {
    // Each type has its own settings, scope defaults and attribute names, so start over
    setState(initialFormState(providerType));
    setHasSubmitted(false);
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasProviderFormErrors(formErrors)) return;
    onSubmit(state, update);
  }

  const title = isEdit ? 'Edit identity provider' : 'Add identity provider';
  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1" info={<InfoLink topic={title} />}>
            {title}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={isEdit ? 'Save changes' : 'Add identity provider'}
            isSubmitting={isSubmitting}
            onCancel={onCancel}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header
                variant="h2"
                description={
                  isEdit
                    ? undefined
                    : 'Choose a social provider, or a SAML or OpenID Connect provider such as your corporate directory.'
                }
              >
                Identity provider
              </Header>
            }
          >
            {isEdit ? (
              <KeyValuePairs
                columns={2}
                items={[
                  { label: 'Identity provider', value: state.providerName },
                  {
                    label: 'Identity provider type',
                    value: PROVIDER_TYPE_LABELS[state.providerType],
                  },
                ]}
              />
            ) : (
              <ProviderTypeTiles
                value={state.providerType}
                takenTypes={takenTypes}
                onChange={changeType}
              />
            )}
          </Container>
          <Container header={<Header variant="h2">{SETUP_HEADERS[state.providerType]}</Header>}>
            <SpaceBetween size="l">
              {isNamed && !isEdit && (
                <FormField
                  label="Provider name"
                  description="The name apps use to send users to this provider. It can't be changed later."
                  constraintText={PROVIDER_NAME_CONSTRAINT}
                  errorText={errors.providerName}
                >
                  <Input
                    value={state.providerName}
                    invalid={Boolean(errors.providerName)}
                    onChange={({ detail }) => update({ providerName: detail.value })}
                  />
                </FormField>
              )}
              <TypeSpecificFields state={state} errors={errors} isEdit={isEdit} onChange={update} />
              {isNamed && (
                <FormField
                  label={
                    <span>
                      Identifiers - <i>optional</i>
                    </span>
                  }
                  description="Email domains or other names that apps can use to choose this provider, for example example.com."
                  constraintText={IDENTIFIER_CONSTRAINT}
                >
                  <IdentifiersEditor
                    identifiers={state.identifiers}
                    errors={errors.identifiers}
                    onChange={(identifiers) => update({ identifiers })}
                  />
                </FormField>
              )}
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Choose the user pool attributes that Cognito fills from the provider's attributes when a user signs in."
              >
                {mappingHeader(state.providerType)}
              </Header>
            }
          >
            <AttributeMappingEditor
              providerType={state.providerType}
              mappings={state.mappings}
              usernameMapping={storedState.usernameMapping}
              attributes={mappableAttributes(userPool.data?.schemaAttributes ?? [])}
              attributesLoading={userPool.isPending}
              errors={errors.mappings}
              onChange={(mappings) => update({ mappings })}
            />
          </Container>
          {renderNotice?.(state)}
          {failure && <DialogError error={failure} />}
        </SpaceBetween>
      </Form>
    </form>
  );
}
