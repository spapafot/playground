import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import type { OAuthVendor } from '../identity-memory-types';
import {
  CLIENT_SECRET_DESCRIPTION,
  DISCOVERY_URL_PLACEHOLDER,
  type DiscoveryType,
  NAME_CONSTRAINT,
  type OAuthClientFormErrors,
  type OAuthClientFormValues,
  VENDOR_OPTIONS,
} from './oauth-client-form';

interface OAuthClientFieldsProps {
  values: OAuthClientFormValues;
  /** Shown once the form was submitted. */
  errors: OAuthClientFormErrors | null;
  onChange: (changes: Partial<OAuthClientFormValues>) => void;
  /** The edit form shows the name but cannot change it. */
  isNameReadOnly?: boolean;
}

function optionalLabel(label: string) {
  return (
    <>
      {label} - <i>optional</i>
    </>
  );
}

/** Built without a capture: the containers of the Add and Edit OAuth client forms. */
export function OAuthClientFields({
  values,
  errors,
  onChange,
  isNameReadOnly = false,
}: OAuthClientFieldsProps) {
  const selectedVendor = VENDOR_OPTIONS.find((option) => option.value === values.vendor) ?? null;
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
              options={VENDOR_OPTIONS}
              onChange={({ detail }) =>
                onChange({ vendor: (detail.selectedOption.value ?? 'GoogleOauth2') as OAuthVendor })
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
            description={CLIENT_SECRET_DESCRIPTION}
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
          </SpaceBetween>
        </Container>
      )}
    </SpaceBetween>
  );
}
