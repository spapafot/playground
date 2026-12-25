import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup, { type RadioGroupProps } from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';

import { JwtAuthorizerFields } from '../../components/JwtAuthorizerFields';
import { ServiceRoleField } from '../../components/ServiceRoleField';
import { formatAuthorizer } from '../tools-format';
import type { Gateway } from '../tools-types';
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
  /** On the edit form: the gateway that it changes. The emulator refuses a new name. */
  storedGateway?: Gateway;
}

const AUTHORIZER_OPTIONS: RadioGroupProps.RadioButtonDefinition[] = [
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
];

/** A gateway that was made elsewhere can have a type that the form does not offer. */
function authorizerOptions(storedType: string | null): RadioGroupProps.RadioButtonDefinition[] {
  if (!storedType || AUTHORIZER_OPTIONS.some((option) => option.value === storedType)) {
    return AUTHORIZER_OPTIONS;
  }
  return [
    ...AUTHORIZER_OPTIONS,
    {
      value: storedType,
      label: formatAuthorizer(storedType),
      description: 'The current setting of this gateway.',
    },
  ];
}

/** Built without a capture: the containers of Create gateway and Edit gateway. */
export function GatewayFormFields({
  values,
  onChange,
  errors,
  defaultRoleName,
  storedGateway,
}: GatewayFormFieldsProps) {
  const isEdit = storedGateway !== undefined;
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
            onChange={({ detail }) => onChange({ authorizerType: detail.value })}
            items={authorizerOptions(storedGateway?.authorizerType ?? null)}
          />
          {values.authorizerType === 'CUSTOM_JWT' && (
            <JwtAuthorizerFields
              values={values}
              onChange={onChange}
              errors={errors}
              keptClaims={storedGateway?.jwt?.customClaims}
            />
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
