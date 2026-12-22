import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { ServiceRoleField } from '../../components/ServiceRoleField';
import type { AuthorizerType } from '../tools-types';
import {
  GATEWAY_DESCRIPTION_CONSTRAINT,
  GATEWAY_NAME_CONSTRAINT,
  type GatewayFormErrors,
  type GatewayFormValues,
} from './gateway-form';

interface GatewayFormFieldsProps {
  values: GatewayFormValues;
  onChange: (changes: Partial<GatewayFormValues>) => void;
  /** Shown once the form was submitted. */
  errors: GatewayFormErrors | null;
  defaultRoleName: string;
  /** The emulator refuses a new name on update. */
  isEdit: boolean;
}

/** Built without a capture: the containers of Create gateway and Edit gateway. */
export function GatewayFormFields({
  values,
  onChange,
  errors,
  defaultRoleName,
  isEdit,
}: GatewayFormFieldsProps) {
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Gateway details</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Gateway name"
            constraintText={isEdit ? "The name can't be changed." : GATEWAY_NAME_CONSTRAINT}
            errorText={errors?.name ?? undefined}
          >
            <Input
              value={values.name}
              placeholder="Enter gateway name"
              disabled={isEdit}
              invalid={Boolean(errors?.name)}
              onChange={({ detail }) => onChange({ name: detail.value })}
            />
          </FormField>
          <FormField
            label={
              <>
                Description - <i>optional</i>
              </>
            }
            constraintText={GATEWAY_DESCRIPTION_CONSTRAINT}
            errorText={errors?.description ?? undefined}
          >
            <Textarea
              value={values.description}
              placeholder="Enter description"
              invalid={Boolean(errors?.description)}
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
          <FormField label="Protocol type">
            <RadioGroup
              value="MCP"
              items={[
                {
                  value: 'MCP',
                  label: 'MCP',
                  description: 'The gateway serves its tools over the Model Context Protocol.',
                },
              ]}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Inbound Auth configurations</Header>}>
        <SpaceBetween size="l">
          <RadioGroup
            ariaLabel="Inbound Auth"
            value={values.authorizerType}
            onChange={({ detail }) => onChange({ authorizerType: detail.value as AuthorizerType })}
            items={[
              {
                value: 'AWS_IAM',
                label: 'Use IAM permissions',
                description: 'Callers sign their requests with AWS credentials (SigV4).',
              },
              {
                value: 'CUSTOM_JWT',
                label: 'Use JSON Web Tokens (JWT)',
                description: 'Callers send a token from your identity provider.',
              },
            ]}
          />
          {values.authorizerType === 'CUSTOM_JWT' && (
            <SpaceBetween size="l">
              <FormField
                label="Discovery URL"
                description="The OpenID Connect discovery URL of your identity provider."
                errorText={errors?.discoveryUrl ?? undefined}
              >
                <Input
                  value={values.discoveryUrl}
                  placeholder="https://<issuer>/.well-known/openid-configuration"
                  invalid={Boolean(errors?.discoveryUrl)}
                  onChange={({ detail }) => onChange({ discoveryUrl: detail.value })}
                />
              </FormField>
              <FormField label="Allowed audiences" constraintText="Separate values with commas.">
                <Input
                  value={values.allowedAudiences}
                  placeholder="Enter audiences"
                  onChange={({ detail }) => onChange({ allowedAudiences: detail.value })}
                />
              </FormField>
              <FormField
                label="Allowed clients"
                constraintText="Separate values with commas. Enter allowed audiences, allowed clients or both."
                errorText={errors?.allowedClients ?? undefined}
              >
                <Input
                  value={values.allowedClients}
                  placeholder="Enter client IDs"
                  invalid={Boolean(errors?.allowedClients)}
                  onChange={({ detail }) => onChange({ allowedClients: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          )}
        </SpaceBetween>
      </Container>
      <Container
        header={
          <Header variant="h2" description="The gateway uses this role to call its targets.">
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
