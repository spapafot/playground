import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { NameAndDescriptionFields } from '../components/NameAndDescriptionFields';
import { OptionalLabel } from '../components/OptionalLabel';
import { ResourceSelectField } from '../components/ResourceSelectField';
import { ServiceRoleField } from '../components/ServiceRoleField';
import { OAuthProviderField } from '../tools/gateways/CredentialProviderField';
import { useGateways } from '../tools/tools-queries';
import {
  type ConsentPortalFormErrors,
  type ConsentPortalFormValues,
  DESCRIPTION_CONSTRAINT,
  NAME_CONSTRAINT,
} from './consent-portal-form';

const SCOPE_ROWS = 3;

interface ConsentPortalFormFieldsProps {
  values: ConsentPortalFormValues;
  /** Shown once the form was submitted. */
  errors: ConsentPortalFormErrors | null;
  onChange: (changes: Partial<ConsentPortalFormValues>) => void;
  defaultRoleName: string;
  /** On the edit form: the service changes neither the gateway nor the name. */
  isEdit?: boolean;
}

function GatewayField({ values, errors, onChange, isEdit }: ConsentPortalFormFieldsProps) {
  const query = useGateways();
  if (isEdit) {
    return (
      <FormField
        label="Gateway"
        constraintText="The gateway can't be changed. For another gateway, create a new portal."
      >
        <Input value={values.gatewayId} disabled />
      </FormField>
    );
  }
  return (
    <ResourceSelectField
      label="Gateway"
      resourceLabel="gateways"
      placeholder="Choose a gateway"
      query={query}
      toOption={({ id, name, authorizerType }) => ({
        value: id,
        label: name,
        description: id,
        disabled: authorizerType !== 'CUSTOM_JWT',
        disabledReason:
          'A consent portal needs a gateway with JSON Web Tokens (JWT) as inbound auth.',
      })}
      value={values.gatewayId}
      onChange={(gatewayId) => onChange({ gatewayId })}
      errorText={errors?.gatewayId}
    />
  );
}

/** Built without a capture. The sections and most labels are those of the AWS documentation. */
export function ConsentPortalFormFields(props: ConsentPortalFormFieldsProps) {
  const { values, errors, onChange, defaultRoleName, isEdit = false } = props;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Consent portal details</Header>}>
        <SpaceBetween size="l">
          <GatewayField {...props} />
          <NameAndDescriptionFields
            values={values}
            errors={
              errors && { name: errors.name ?? null, description: errors.description ?? null }
            }
            onChange={onChange}
            nameConstraint={NAME_CONSTRAINT}
            descriptionConstraint={DESCRIPTION_CONSTRAINT}
            isNameReadOnly={isEdit}
          />
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The identity provider (IdP) with which the users of the portal sign in."
          >
            IdP credential configurations
          </Header>
        }
      >
        <SpaceBetween size="l">
          <OAuthProviderField
            label="IdP credential provider"
            value={values.credentialProviderArn}
            onChange={(credentialProviderArn) => onChange({ credentialProviderArn })}
            errorText={errors?.credentialProviderArn ?? undefined}
          />
          <FormField
            label="Scopes"
            description="What the portal asks the identity provider for. A sign-in needs openid."
            constraintText="Enter one per line."
            errorText={errors?.scopes}
          >
            <Textarea
              value={values.scopes}
              rows={SCOPE_ROWS}
              placeholder="openid"
              onChange={({ detail }) => onChange({ scopes: detail.value })}
            />
          </FormField>
          <FormField
            label={<OptionalLabel>Audience</OptionalLabel>}
            description="For an identity provider that needs one to issue a token."
          >
            <Input
              value={values.audience}
              placeholder="Enter an audience"
              onChange={({ detail }) => onChange({ audience: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header
            variant="h2"
            description="The service role that the portal assumes to read the gateway. The emulator doesn't check its permissions."
          >
            Permissions
          </Header>
        }
      >
        <ServiceRoleField
          value={values.role}
          onChange={(role) => onChange({ role })}
          defaultRoleName={defaultRoleName}
          errorText={errors?.role}
        />
      </Container>
    </SpaceBetween>
  );
}
