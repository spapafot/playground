import Box from '@cloudscape-design/components/box';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Tiles from '@cloudscape-design/components/tiles';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { JsonEditor } from '../../../../components/JsonEditor';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { hasErrors } from '../tools-format';
import { toolsPaths } from '../tools-paths';
import { useCreateTarget, useGateway } from '../tools-queries';
import type { ApiKeyLocation, TargetType } from '../tools-types';
import {
  INITIAL_TARGET_VALUES,
  type McpAuthType,
  type OpenApiAuthType,
  outboundAuthType,
  TARGET_NAME_CONSTRAINT,
  type TargetFormErrors,
  type TargetFormValues,
  toCreateTargetInput,
  validateTargetForm,
} from './target-form';
import { isNotFound } from '../../../../api/client';
import { NotFoundState } from '../../../../components/NotFoundState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { LoadingState } from '../../../../components/LoadingState';

interface SectionProps {
  values: TargetFormValues;
  change: (changes: Partial<TargetFormValues>) => void;
  errors: TargetFormErrors | null;
}

function TargetConfigurationSection({ values, change, errors }: SectionProps) {
  return (
    <Container header={<Header variant="h2">Target configuration</Header>}>
      <SpaceBetween size="l">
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
          </SpaceBetween>
        )}
        {values.targetType === 'OPEN_API_SCHEMA' && (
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

function ProviderFields({ values, change, errors }: SectionProps) {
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

function OutboundAuthSection(props: SectionProps) {
  const { values, change } = props;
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

function AddTargetForm({ gatewayId }: { gatewayId: string }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createTarget = useCreateTarget(gatewayId);
  const [values, setValues] = useState<TargetFormValues>(INITIAL_TARGET_VALUES);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateTargetForm(values);
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<TargetFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasErrors(errors)) return;
    createTarget.mutate(toCreateTargetInput(values), {
      onSuccess: (target) => {
        notify({ type: 'success', content: `Target ${target.name} added.` });
        navigate(toolsPaths.gateway(gatewayId));
      },
      onError: (error) => reportError(error, 'Failed to add target'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Add target</Header>}
        actions={
          <FormActions
            submitLabel="Add target"
            isSubmitting={createTarget.isPending}
            onCancel={() => navigate(toolsPaths.gateway(gatewayId))}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Target details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Target name"
                constraintText={TARGET_NAME_CONSTRAINT}
                errorText={shownErrors?.name ?? undefined}
              >
                <Input
                  value={values.name}
                  placeholder="Enter target name"
                  invalid={Boolean(shownErrors?.name)}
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
                errorText={shownErrors?.description ?? undefined}
              >
                <Textarea
                  value={values.description}
                  placeholder="Enter description"
                  invalid={Boolean(shownErrors?.description)}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <TargetConfigurationSection values={values} change={change} errors={shownErrors} />
          <OutboundAuthSection values={values} change={change} errors={shownErrors} />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture: Lambda, OpenAPI (inline) and MCP server targets. */
export function AddTargetPage() {
  const { gatewayId = '' } = useParams();
  const { data: gateway, error, isPending, refetch } = useGateway(gatewayId);

  if (isNotFound(error)) {
    return (
      <NotFoundState
        title="Gateway not found"
        message={`Gateway ${gatewayId} does not exist in the emulator.`}
        backHref={toolsPaths.gateways()}
        backText="Go to Gateways"
      />
    );
  }
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="gateway" onRetry={() => void refetch()} />
    );
  }
  if (isPending || !gateway) return <LoadingState text="Loading gateway" />;
  return <AddTargetForm gatewayId={gatewayId} />;
}
