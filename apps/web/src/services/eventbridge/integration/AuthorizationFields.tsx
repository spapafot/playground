import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';

import type { AuthorizationErrors, AuthorizationValues } from './connection-form-model';
import { ConnectionParametersEditor } from './ConnectionParametersEditor';
import {
  AUTHORIZATION_TYPES,
  type AuthorizationType,
  OAUTH_HTTP_METHODS,
  type OauthHttpMethod,
} from './integration-types';

export const AUTHORIZATION_TYPE_LABELS: Record<AuthorizationType, string> = {
  BASIC: 'Basic (Username/Password)',
  OAUTH_CLIENT_CREDENTIALS: 'OAuth Client Credentials',
  API_KEY: 'API Key',
};

const AUTHORIZATION_TYPE_DESCRIPTIONS: Record<AuthorizationType, string> = {
  BASIC: 'Sends a username and a password in the Authorization header.',
  OAUTH_CLIENT_CREDENTIALS: 'Gets a token from an authorization endpoint and sends it.',
  API_KEY: 'Sends a key in a header of your choice.',
};

const METHOD_OPTIONS = OAUTH_HTTP_METHODS.map((method) => ({ value: method, label: method }));

interface AuthorizationFieldsProps {
  values: AuthorizationValues;
  errors: AuthorizationErrors;
  /** Shown on the secret fields of an edit, which start empty. */
  secretPlaceholder?: string;
  onChange: (changes: Partial<AuthorizationValues>) => void;
}

/** The authorization type with its settings, and the parameters every request carries. */
export function AuthorizationFields({
  values,
  errors,
  secretPlaceholder,
  onChange,
}: AuthorizationFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="Authorization type">
        <Tiles
          value={values.authorizationType}
          columns={AUTHORIZATION_TYPES.length}
          items={AUTHORIZATION_TYPES.map((type) => ({
            value: type,
            label: AUTHORIZATION_TYPE_LABELS[type],
            description: AUTHORIZATION_TYPE_DESCRIPTIONS[type],
          }))}
          onChange={({ detail }) =>
            onChange({ authorizationType: detail.value as AuthorizationType })
          }
        />
      </FormField>
      {values.authorizationType === 'API_KEY' && (
        <SpaceBetween size="l">
          <FormField label="API key name" errorText={errors.apiKeyName}>
            <Input
              value={values.apiKeyName}
              placeholder="x-api-key"
              onChange={({ detail }) => onChange({ apiKeyName: detail.value })}
            />
          </FormField>
          <FormField label="Value" errorText={errors.apiKeyValue}>
            <Input
              value={values.apiKeyValue}
              type="password"
              placeholder={secretPlaceholder}
              onChange={({ detail }) => onChange({ apiKeyValue: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      )}
      {values.authorizationType === 'BASIC' && (
        <SpaceBetween size="l">
          <FormField label="Username" errorText={errors.username}>
            <Input
              value={values.username}
              onChange={({ detail }) => onChange({ username: detail.value })}
            />
          </FormField>
          <FormField label="Password" errorText={errors.password}>
            <Input
              value={values.password}
              type="password"
              placeholder={secretPlaceholder}
              onChange={({ detail }) => onChange({ password: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      )}
      {values.authorizationType === 'OAUTH_CLIENT_CREDENTIALS' && (
        <SpaceBetween size="l">
          <FormField
            label="Authorization endpoint"
            description="The token endpoint of the authorization server."
            errorText={errors.authorizationEndpoint}
          >
            <Input
              value={values.authorizationEndpoint}
              type="url"
              placeholder="https://example.com/oauth/token"
              onChange={({ detail }) => onChange({ authorizationEndpoint: detail.value })}
            />
          </FormField>
          <FormField label="HTTP method">
            <Select
              selectedOption={{ value: values.oauthHttpMethod, label: values.oauthHttpMethod }}
              options={METHOD_OPTIONS}
              onChange={({ detail }) =>
                onChange({ oauthHttpMethod: detail.selectedOption.value as OauthHttpMethod })
              }
            />
          </FormField>
          <FormField label="Client ID" errorText={errors.clientId}>
            <Input
              value={values.clientId}
              onChange={({ detail }) => onChange({ clientId: detail.value })}
            />
          </FormField>
          <FormField label="Client secret" errorText={errors.clientSecret}>
            <Input
              value={values.clientSecret}
              type="password"
              placeholder={secretPlaceholder}
              onChange={({ detail }) => onChange({ clientSecret: detail.value })}
            />
          </FormField>
          <ConnectionParametersEditor
            label="OAuth Http Parameters"
            description="Sent with the request to the authorization endpoint."
            entries={values.oauthParameters}
            errorText={errors.oauthParameters}
            onChange={(oauthParameters) => onChange({ oauthParameters })}
          />
        </SpaceBetween>
      )}
      <ConnectionParametersEditor
        label="Invocation Http Parameters"
        description="Sent with every request to the API destinations of this connection."
        entries={values.invocationParameters}
        errorText={errors.invocationParameters}
        onChange={(invocationParameters) => onChange({ invocationParameters })}
      />
    </SpaceBetween>
  );
}
