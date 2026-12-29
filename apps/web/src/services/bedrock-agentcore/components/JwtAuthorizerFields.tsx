import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';

import {
  formatAdvertisedScopes,
  formatCustomClaims,
  type JwtFormErrors,
  type JwtFormValues,
} from './jwt-authorizer';

const LIST_CONSTRAINT = 'Separate values with commas.';

interface JwtAuthorizerFieldsProps {
  values: JwtFormValues;
  onChange: (changes: Partial<JwtFormValues>) => void;
  /** Shown once the form was submitted. */
  errors: JwtFormErrors | null;
}

/** Built without a capture: how a gateway checks the token of a caller. */
export function JwtAuthorizerFields({ values, onChange, errors }: JwtAuthorizerFieldsProps) {
  const advertisedScopes = formatAdvertisedScopes(values.advertisedScopeMapping);
  return (
    <SpaceBetween size="l">
      <FormField
        label="Discovery URL"
        description="The OpenID Connect discovery URL of your identity provider."
        errorText={errors?.discoveryUrl}
      >
        <Input
          value={values.discoveryUrl}
          placeholder="https://<issuer>/.well-known/openid-configuration"
          invalid={Boolean(errors?.discoveryUrl)}
          onChange={({ detail }) => onChange({ discoveryUrl: detail.value })}
        />
      </FormField>
      <FormField label="Allowed audiences" constraintText={LIST_CONSTRAINT}>
        <Input
          value={values.allowedAudiences}
          placeholder="Enter audiences"
          onChange={({ detail }) => onChange({ allowedAudiences: detail.value })}
        />
      </FormField>
      <FormField
        label="Allowed clients"
        constraintText={`${LIST_CONSTRAINT} Enter allowed audiences, allowed clients or allowed scopes.`}
        errorText={errors?.allowedClients}
      >
        <Input
          value={values.allowedClients}
          placeholder="Enter client IDs"
          invalid={Boolean(errors?.allowedClients)}
          onChange={({ detail }) => onChange({ allowedClients: detail.value })}
        />
      </FormField>
      <FormField label="Allowed scopes" constraintText={LIST_CONSTRAINT}>
        <Input
          value={values.allowedScopes}
          placeholder="Enter scopes"
          onChange={({ detail }) => onChange({ allowedScopes: detail.value })}
        />
      </FormField>
      {values.customClaims.length > 0 && (
        <Alert type="info">
          A token must also have these claims: {formatCustomClaims(values.customClaims)}. This form
          cannot change them, and saving keeps them.
        </Alert>
      )}
      {values.allowedGateways.length > 0 && (
        <Alert type="info">
          Only these gateways and workload identities can call: {values.allowedGateways.join(', ')}.
          This form cannot change them, and saving keeps them.
        </Alert>
      )}
      {advertisedScopes !== '' && (
        <Alert type="info">
          Clients see other names for these scopes: {advertisedScopes}. This form cannot change
          them, and saving keeps them.
        </Alert>
      )}
    </SpaceBetween>
  );
}
