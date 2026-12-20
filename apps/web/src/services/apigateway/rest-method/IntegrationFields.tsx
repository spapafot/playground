import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../components/InfoLink';
import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { REST_METHODS } from '../apigateway-format';
import type { AwsActionType } from '../apigateway-types';
import { useRestVpcLinks } from '../vpc-links/vpc-links-queries';
import {
  AWS_INTEGRATION_SERVICES,
  type IntegrationChoice,
  type IntegrationFormErrors,
  type IntegrationFormValues,
} from './integration-form-model';

const INTEGRATION_TILES = [
  {
    value: 'lambda',
    label: 'Lambda function',
    description: 'Integrate your API with a Lambda function.',
  },
  { value: 'http', label: 'HTTP', description: 'Integrate with an existing HTTP endpoint.' },
  {
    value: 'mock',
    label: 'Mock',
    description: 'Generate a response based on API Gateway mappings and transformations.',
  },
  {
    value: 'aws',
    label: 'AWS service',
    description: 'Integrate with an AWS service.',
  },
  {
    value: 'vpc-link',
    label: 'VPC link',
    description: 'Integrate with a resource that is not accessible over the public internet.',
  },
];
const INTEGRATION_TILE_COLUMNS = 3;
const AWS_METHODS = REST_METHODS.filter((method) => method !== 'ANY');

function toOption(value: string) {
  return { value, label: value };
}

interface IntegrationFieldsProps {
  values: IntegrationFormValues;
  errors: IntegrationFormErrors;
  onChange: (changes: Partial<IntegrationFormValues>) => void;
}

function ProxyToggle({
  label,
  description,
  checked,
  onChange,
}: {
  label: string;
  description: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <FormField label={label} info={<InfoLink topic={label} />} description={description}>
      <Toggle
        checked={checked}
        ariaLabel={label}
        onChange={({ detail }) => onChange(detail.checked)}
      />
    </FormField>
  );
}

function EndpointFields({ values, errors, onChange }: IntegrationFieldsProps) {
  return (
    <SpaceBetween size="l">
      <FormField label="HTTP method">
        <Select
          selectedOption={toOption(values.httpEndpointMethod)}
          options={REST_METHODS.map(toOption)}
          ariaLabel="HTTP method"
          onChange={({ detail }) =>
            onChange({ httpEndpointMethod: detail.selectedOption.value ?? 'GET' })
          }
        />
      </FormField>
      <FormField label="Endpoint URL" errorText={errors.endpointUrl}>
        <Input
          value={values.endpointUrl}
          placeholder="Enter an endpoint URL"
          ariaLabel="Endpoint URL"
          type="url"
          onChange={({ detail }) => onChange({ endpointUrl: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function VpcLinkField({ values, errors, onChange }: IntegrationFieldsProps) {
  const { data: links, isPending, error, refetch } = useRestVpcLinks();
  const options = (links ?? []).map((link) => ({
    value: link.id,
    label: link.name,
    description: link.id,
  }));
  return (
    <FormField label="VPC link" errorText={errors.vpcLinkId}>
      <Select
        selectedOption={options.find((option) => option.value === values.vpcLinkId) ?? null}
        options={options}
        placeholder="Choose a VPC link"
        ariaLabel="VPC link"
        empty="No VPC links. Create one on the VPC links page."
        statusType={isPending ? 'loading' : error ? 'error' : 'finished'}
        loadingText="Loading VPC links"
        errorText="The VPC links could not be loaded."
        recoveryText="Retry"
        onLoadItems={() => void refetch()}
        onChange={({ detail }) => onChange({ vpcLinkId: detail.selectedOption.value ?? null })}
      />
    </FormField>
  );
}

function AwsServiceFields({ values, errors, onChange }: IntegrationFieldsProps) {
  const selectedService =
    AWS_INTEGRATION_SERVICES.find((service) => service.value === values.awsService) ?? null;
  return (
    <SpaceBetween size="l">
      <FormField label="AWS service" errorText={errors.awsService}>
        <Select
          selectedOption={selectedService}
          options={AWS_INTEGRATION_SERVICES}
          filteringType="auto"
          placeholder="Choose an AWS service"
          ariaLabel="AWS service"
          onChange={({ detail }) => onChange({ awsService: detail.selectedOption.value ?? '' })}
        />
      </FormField>
      <FormField
        label={
          <>
            AWS subdomain - <i>optional</i>
          </>
        }
        description="The subdomain some services use, such as a bucket name."
      >
        <Input
          value={values.awsSubdomain}
          ariaLabel="AWS subdomain"
          onChange={({ detail }) => onChange({ awsSubdomain: detail.value })}
        />
      </FormField>
      <FormField label="HTTP method">
        <Select
          selectedOption={toOption(values.awsMethod)}
          options={AWS_METHODS.map(toOption)}
          ariaLabel="AWS service HTTP method"
          onChange={({ detail }) => onChange({ awsMethod: detail.selectedOption.value ?? 'POST' })}
        />
      </FormField>
      <FormField label="Action type">
        <RadioGroup
          value={values.awsActionType}
          ariaLabel="Action type"
          items={[
            { value: 'action', label: 'Use action name' },
            { value: 'path', label: 'Use path override' },
          ]}
          onChange={({ detail }) =>
            onChange({ awsActionType: detail.value as AwsActionType, awsActionValue: '' })
          }
        />
      </FormField>
      <FormField
        label={values.awsActionType === 'action' ? 'Action name' : 'Path override'}
        description={
          values.awsActionType === 'action'
            ? 'For example SendMessage or PutItem.'
            : 'For example 000000000000/my-queue for SQS.'
        }
        errorText={errors.awsActionValue}
      >
        <Input
          value={values.awsActionValue}
          ariaLabel={values.awsActionType === 'action' ? 'Action name' : 'Path override'}
          onChange={({ detail }) => onChange({ awsActionValue: detail.value })}
        />
      </FormField>
      <FormField
        label="Execution role"
        description="The ARN of the IAM role API Gateway assumes to call the service."
        errorText={errors.roleArn}
      >
        <Input
          value={values.roleArn}
          placeholder="arn:aws:iam::000000000000:role/apigateway-role"
          ariaLabel="Execution role"
          onChange={({ detail }) => onChange({ roleArn: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

/** The integration type tiles and the fields of the chosen type, as on Create method. */
export function IntegrationFields(props: IntegrationFieldsProps) {
  const { values, errors, onChange } = props;
  return (
    <SpaceBetween size="l">
      <FormField label="Integration type">
        <Tiles
          value={values.integrationType}
          items={INTEGRATION_TILES}
          columns={INTEGRATION_TILE_COLUMNS}
          ariaLabel="Integration type"
          onChange={({ detail }) =>
            onChange({ integrationType: detail.value as IntegrationChoice })
          }
        />
      </FormField>
      {values.integrationType === 'lambda' && (
        <SpaceBetween size="l">
          <ProxyToggle
            label="Lambda proxy integration"
            description="Send the request to your Lambda function as a structured event."
            checked={values.lambdaProxy}
            onChange={(lambdaProxy) => onChange({ lambdaProxy })}
          />
          <LambdaFunctionField
            value={values.functionValue}
            errorText={errors.functionValue}
            description="Provide the Lambda function name or ARN. API Gateway gets permission to invoke it."
            onChange={(functionValue) => onChange({ functionValue })}
          />
        </SpaceBetween>
      )}
      {values.integrationType === 'http' && (
        <SpaceBetween size="l">
          <ProxyToggle
            label="HTTP proxy integration"
            description="Send the request to the HTTP endpoint and return its response to the client unchanged."
            checked={values.httpProxy}
            onChange={(httpProxy) => onChange({ httpProxy })}
          />
          <EndpointFields {...props} />
        </SpaceBetween>
      )}
      {values.integrationType === 'aws' && <AwsServiceFields {...props} />}
      {values.integrationType === 'vpc-link' && (
        <SpaceBetween size="l">
          <ProxyToggle
            label="VPC proxy integration"
            description="Send the request to the endpoint through the VPC link and return its response unchanged."
            checked={values.httpProxy}
            onChange={(httpProxy) => onChange({ httpProxy })}
          />
          <EndpointFields {...props} />
          <VpcLinkField {...props} />
        </SpaceBetween>
      )}
    </SpaceBetween>
  );
}
