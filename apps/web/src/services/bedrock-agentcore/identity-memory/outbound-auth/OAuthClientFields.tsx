import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { OAuthClient } from '../identity-memory-types';
import {
  CLIENT_SECRET_DESCRIPTION,
  DISCOVERY_URL_PLACEHOLDER,
  type DiscoveryType,
  formatOtherSettings,
  keepsClientSecret,
  NAME_CONSTRAINT,
  type OAuthClientFormErrors,
  type OAuthClientFormValues,
  vendorOptions,
} from './oauth-client-form';

interface OAuthClientFieldsProps {
  values: OAuthClientFormValues;
  /** Shown once the form was submitted. */
  errors: OAuthClientFormErrors | null;
  onChange: (changes: Partial<OAuthClientFormValues>) => void;
  /** On the edit form: the client that it changes. It keeps its name. */
  storedClient?: OAuthClient;
}

function optionalLabel(label: string) {
  return (
    <>
      {label} - <i>optional</i>
    </>
  );
}

function secretDescription(
  storedClient: OAuthClient | undefined,
  values: OAuthClientFormValues,
): string {
  if (!storedClient || !keepsClientSecret(storedClient, values)) return CLIENT_SECRET_DESCRIPTION;
  if (storedClient.clientSecretSource !== 'EXTERNAL') {
    return 'This client signs in without a client secret. Leave this empty to keep it so.';
  }
  return `You keep this secret in ${storedClient.clientSecretArn}. Leave this empty to go on using it. A secret that you enter here is stored by AgentCore instead.`;
}

/** Built without a capture: the containers of the Add and Edit OAuth client forms. */
export function OAuthClientFields({
  values,
  errors,
  onChange,
  storedClient,
}: OAuthClientFieldsProps) {
  const isNameReadOnly = storedClient !== undefined;
  const providerOptions = vendorOptions(storedClient?.vendor ?? null);
  const selectedVendor = providerOptions.find((option) => option.value === values.vendor) ?? null;
  const keptSettings =
    storedClient?.vendor === values.vendor ? (storedClient?.otherSettings ?? []) : [];
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">OAuth client details</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Name"
            description="A name to identify the OAuth client in your agent code."
            constraintText={isNameReadOnly ? undefined : NAME_CONSTRAINT}
            errorText={errors?.name}
          >
            <Input
              value={values.name}
              readOnly={isNameReadOnly}
              placeholder="Enter a name"
              invalid={Boolean(errors?.name)}
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField label="Provider" description="The identity provider the client signs in to.">
            <Select
              selectedOption={selectedVendor}
              options={providerOptions}
              onChange={({ detail }) =>
                onChange({ vendor: detail.selectedOption.value ?? values.vendor })
              }
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The credentials of the OAuth client you registered with the provider."
          >
            Client credentials
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Client ID" errorText={errors?.clientId}>
            <Input
              value={values.clientId}
              placeholder="Enter the client ID"
              invalid={Boolean(errors?.clientId)}
              onChange={({ detail }) => onChange({ clientId: detail.value })}
            />
          </FormField>
          <FormField
            label="Client secret"
            description={secretDescription(storedClient, values)}
            errorText={errors?.clientSecret}
          >
            <Input
              type="password"
              value={values.clientSecret}
              placeholder="Enter the client secret"
              autoComplete={false}
              invalid={Boolean(errors?.clientSecret)}
              onChange={({ detail }) => onChange({ clientSecret: detail.value })}
            />
          </FormField>
          {values.vendor === 'MicrosoftOauth2' && (
            <FormField
              label={optionalLabel('Tenant ID')}
              description="The Microsoft Entra ID tenant. Without it, any tenant can sign in."
            >
              <Input
                value={values.tenantId}
                placeholder="Enter the tenant ID"
                onChange={({ detail }) => onChange({ tenantId: detail.value })}
              />
            </FormField>
          )}
        </SpaceBetween>
      </Container>
      {values.vendor === 'CustomOauth2' && (
        <Container
          header={
            <Header
              variant="h2"
              description="How AgentCore finds the provider's authorization and token endpoints."
            >
              Provider configuration
            </Header>
          }
        >
          <SpaceBetween size="l">
            <FormField label="Configuration type">
              <RadioGroup
                value={values.discoveryType}
                onChange={({ detail }) =>
                  onChange({ discoveryType: detail.value as DiscoveryType })
                }
                items={[
                  {
                    value: 'url',
                    label: 'Discovery URL',
                    description: 'The OpenID Connect discovery document of the provider.',
                  },
                  {
                    value: 'metadata',
                    label: 'Manual configuration',
                    description: 'Enter the issuer and the endpoints yourself.',
                  },
                ]}
              />
            </FormField>
            {values.discoveryType === 'url' ? (
              <FormField label="Discovery URL" errorText={errors?.discoveryUrl}>
                <Input
                  value={values.discoveryUrl}
                  placeholder={DISCOVERY_URL_PLACEHOLDER}
                  invalid={Boolean(errors?.discoveryUrl)}
                  onChange={({ detail }) => onChange({ discoveryUrl: detail.value })}
                />
              </FormField>
            ) : (
              <SpaceBetween size="l">
                <FormField label="Issuer" errorText={errors?.issuer}>
                  <Input
                    value={values.issuer}
                    placeholder="https://<issuer>"
                    invalid={Boolean(errors?.issuer)}
                    onChange={({ detail }) => onChange({ issuer: detail.value })}
                  />
                </FormField>
                <FormField label="Authorization endpoint" errorText={errors?.authorizationEndpoint}>
                  <Input
                    value={values.authorizationEndpoint}
                    placeholder="https://<issuer>/authorize"
                    invalid={Boolean(errors?.authorizationEndpoint)}
                    onChange={({ detail }) => onChange({ authorizationEndpoint: detail.value })}
                  />
                </FormField>
                <FormField label="Token endpoint" errorText={errors?.tokenEndpoint}>
                  <Input
                    value={values.tokenEndpoint}
                    placeholder="https://<issuer>/token"
                    invalid={Boolean(errors?.tokenEndpoint)}
                    onChange={({ detail }) => onChange({ tokenEndpoint: detail.value })}
                  />
                </FormField>
              </SpaceBetween>
            )}
            {keptSettings.length > 0 && (
              <Alert type="info">
                This client also has settings that this form cannot change:{' '}
                {formatOtherSettings(keptSettings)}. Saving keeps them.
              </Alert>
            )}
          </SpaceBetween>
        </Container>
      )}
    </SpaceBetween>
  );
}
