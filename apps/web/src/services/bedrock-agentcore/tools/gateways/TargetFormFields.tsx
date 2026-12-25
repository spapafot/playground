import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';

import { JsonEditor } from '../../../../components/JsonEditor';
import { formatOutboundAuth, formatTargetType } from '../tools-format';
import type { ApiKeyLocation, Target, TargetType } from '../tools-types';
import {
  hasEditableAuth,
  hasInlineSchema,
  isStoredType,
  type McpAuthType,
  type OpenApiAuthType,
  outboundAuthType,
  TARGET_NAME_CONSTRAINT,
  type TargetFormErrors,
  type TargetFormValues,
} from './target-form';

interface TargetFormFieldsProps {
  values: TargetFormValues;
  change: (changes: Partial<TargetFormValues>) => void;
  errors: TargetFormErrors | null;
  /** The target that is edited. Its type is fixed, and it can hold settings for no field here. */
  stored?: Target;
}

/** A setting that the form shows but cannot change. */
function FixedSetting({ label, children }: { label: string; children: string }) {
  return (
    <div>
      <Box variant="awsui-key-label">{label}</Box>
      <Box color="text-body-secondary">{children}</Box>
    </div>
  );
}

function TargetConfigurationSection({ values, change, errors, stored }: TargetFormFieldsProps) {
  const isInS3 = stored !== undefined && isStoredType(stored, values) && !hasInlineSchema(stored);
  return (
    <Container header={<Header variant="h2">Target configuration</Header>}>
      <SpaceBetween size="l">
        {stored ? (
          <FixedSetting label="Target type">{formatTargetType(values.targetType)}</FixedSetting>
        ) : (
          <FormField label="Target type">
            <Tiles
              ariaLabel="Target type"
              value={values.targetType}
              onChange={({ detail }) => change({ targetType: detail.value as TargetType })}
              items={[
                {
                  value: 'LAMBDA',
                  label: 'Lambda ARN',
                  description: 'Tools served by a Lambda function.',
                },
                {
                  value: 'OPEN_API_SCHEMA',
                  label: 'OpenAPI schema',
                  description: 'Tools from the operations of a REST API.',
                },
                {
                  value: 'MCP_SERVER',
                  label: 'MCP server',
                  description: 'Tools of an existing MCP server.',
                },
              ]}
            />
          </FormField>
        )}
        {stored && !stored.targetType && isStoredType(stored, values) && (
          <Box color="text-body-secondary">
            Playground has no form for this configuration. It stays as it is.
          </Box>
        )}
        {values.targetType === 'LAMBDA' && (
          <SpaceBetween size="l">
            <FormField label="Lambda ARN" errorText={errors?.lambdaArn ?? undefined}>
              <Input
                value={values.lambdaArn}
                placeholder="arn:aws:lambda:us-east-1:<account>:function:<name>"
                invalid={Boolean(errors?.lambdaArn)}
                onChange={({ detail }) => change({ lambdaArn: detail.value })}
              />
            </FormField>
            {isInS3 ? (
              <FixedSetting label="Tool schema">
                The schema is in Amazon S3. It stays as it is.
              </FixedSetting>
            ) : (
              <FormField
                label="Tool schema"
                description="The tools the function serves: an array of definitions with name, description and inputSchema."
                errorText={errors?.toolSchema ?? undefined}
                stretch
              >
                <JsonEditor
                  ariaLabel="Tool schema"
                  value={values.toolSchema}
                  onChange={(toolSchema) => change({ toolSchema })}
                  height={280}
                  validate
                />
              </FormField>
            )}
          </SpaceBetween>
        )}
        {values.targetType === 'OPEN_API_SCHEMA' && isInS3 && (
          <FixedSetting label="OpenAPI schema">
            The schema is in Amazon S3. It stays as it is.
          </FixedSetting>
        )}
        {values.targetType === 'OPEN_API_SCHEMA' && !isInS3 && (
          <FormField
            label="OpenAPI schema"
            description="The OpenAPI document that describes the API, defined inline."
            errorText={errors?.openApiSchema ?? undefined}
            stretch
          >
            <JsonEditor
              ariaLabel="OpenAPI schema"
              value={values.openApiSchema}
              onChange={(openApiSchema) => change({ openApiSchema })}
              height={320}
              validate
            />
          </FormField>
        )}
        {values.targetType === 'MCP_SERVER' && (
          <FormField
            label="MCP endpoint"
            description="The gateway lists the server's tools from this endpoint."
            errorText={errors?.endpoint ?? undefined}
          >
            <Input
              value={values.endpoint}
              placeholder="https://<server>/mcp"
              invalid={Boolean(errors?.endpoint)}
              onChange={({ detail }) => change({ endpoint: detail.value })}
            />
          </FormField>
        )}
      </SpaceBetween>
    </Container>
  );
}

function ProviderFields({ values, change, errors }: TargetFormFieldsProps) {
  const type = outboundAuthType(values);
  if (type === 'OAUTH') {
    return (
      <SpaceBetween size="l">
        <FormField
          label="OAuth credential provider ARN"
          errorText={errors?.providerArn ?? undefined}
        >
          <Input
            value={values.providerArn}
            placeholder="arn:aws:bedrock-agentcore:us-east-1:<account>:token-vault/default/oauth2credentialprovider/<name>"
            invalid={Boolean(errors?.providerArn)}
            onChange={({ detail }) => change({ providerArn: detail.value })}
          />
        </FormField>
        <FormField label="Scopes" constraintText="Separate values with commas.">
          <Input
            value={values.scopes}
            placeholder="Enter scopes"
            onChange={({ detail }) => change({ scopes: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    );
  }
  if (type === 'API_KEY') {
    return (
      <SpaceBetween size="l">
        <FormField
          label="API key credential provider ARN"
          errorText={errors?.providerArn ?? undefined}
        >
          <Input
            value={values.providerArn}
            placeholder="arn:aws:bedrock-agentcore:us-east-1:<account>:token-vault/default/apikeycredentialprovider/<name>"
            invalid={Boolean(errors?.providerArn)}
            onChange={({ detail }) => change({ providerArn: detail.value })}
          />
        </FormField>
        <FormField label="Location">
          <RadioGroup
            ariaLabel="Location"
            value={values.apiKeyLocation}
            onChange={({ detail }) => change({ apiKeyLocation: detail.value as ApiKeyLocation })}
            items={[
              { value: 'HEADER', label: 'Header' },
              { value: 'QUERY_PARAMETER', label: 'Query parameter' },
            ]}
          />
        </FormField>
        <FormField
          label={
            <>
              Parameter name - <i>optional</i>
            </>
          }
        >
          <Input
            value={values.parameterName}
            placeholder="x-api-key"
            onChange={({ detail }) => change({ parameterName: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <>
              Prefix - <i>optional</i>
            </>
          }
        >
          <Input
            value={values.prefix}
            placeholder="Bearer"
            onChange={({ detail }) => change({ prefix: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    );
  }
  return null;
}

function OutboundAuthSection(props: TargetFormFieldsProps) {
  const { values, change, stored } = props;
  if (stored && isStoredType(stored, values) && !hasEditableAuth(stored)) {
    return (
      <Container header={<Header variant="h2">Outbound Auth configurations</Header>}>
        <FixedSetting label="Type">
          {`${stored.outboundAuth.map(({ type }) => formatOutboundAuth(type)).join(', ')}. Playground has no form for it. It stays as it is.`}
        </FixedSetting>
      </Container>
    );
  }
  return (
    <Container header={<Header variant="h2">Outbound Auth configurations</Header>}>
      <SpaceBetween size="l">
        {values.targetType === 'LAMBDA' && (
          <FormField label="IAM role">
            <Box color="text-body-secondary">
              The gateway uses its service role to invoke the function.
            </Box>
          </FormField>
        )}
        {values.targetType === 'OPEN_API_SCHEMA' && (
          <RadioGroup
            ariaLabel="Outbound Auth"
            value={values.openApiAuth}
            onChange={({ detail }) => change({ openApiAuth: detail.value as OpenApiAuthType })}
            items={[
              { value: 'OAUTH', label: 'OAuth client' },
              { value: 'API_KEY', label: 'API key' },
            ]}
          />
        )}
        {values.targetType === 'MCP_SERVER' && (
          <RadioGroup
            ariaLabel="Outbound Auth"
            value={values.mcpAuth}
            onChange={({ detail }) => change({ mcpAuth: detail.value as McpAuthType })}
            items={[
              { value: 'NONE', label: 'No authorization' },
              { value: 'OAUTH', label: 'OAuth client' },
            ]}
          />
        )}
        <ProviderFields {...props} />
      </SpaceBetween>
    </Container>
  );
}

function TargetDetailsSection({ values, change, errors }: TargetFormFieldsProps) {
  return (
    <Container header={<Header variant="h2">Target details</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="Target name"
          constraintText={TARGET_NAME_CONSTRAINT}
          errorText={errors?.name ?? undefined}
        >
          <Input
            value={values.name}
            placeholder="Enter target name"
            invalid={Boolean(errors?.name)}
            onChange={({ detail }) => change({ name: detail.value })}
          />
        </FormField>
        <FormField
          label={
            <>
              Description - <i>optional</i>
            </>
          }
          constraintText="The description can have up to 200 characters."
          errorText={errors?.description ?? undefined}
        >
          <Textarea
            value={values.description}
            placeholder="Enter description"
            invalid={Boolean(errors?.description)}
            onChange={({ detail }) => change({ description: detail.value })}
          />
        </FormField>
      </SpaceBetween>
    </Container>
  );
}

/** The fields of a gateway target, for Add target and Edit target. */
export function TargetFormFields(props: TargetFormFieldsProps) {
  return (
    <SpaceBetween size="l">
      <TargetDetailsSection {...props} />
      <TargetConfigurationSection {...props} />
      <OutboundAuthSection {...props} />
    </SpaceBetween>
  );
}
