import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Grid from '@cloudscape-design/components/grid';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { InfoLink } from '../../../components/InfoLink';
import { ROUTE_METHODS } from '../apigateway-format';
import type { IpAddressType } from '../apigateway-types';
import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import {
  type ConfigureErrors,
  createEmptyIntegration,
  type HttpApiWizardValues,
  type IntegrationDraft,
  type IntegrationType,
} from './http-wizard-model';

const INTEGRATION_TYPE_OPTIONS = [
  { value: 'lambda', label: 'Lambda' },
  { value: 'http', label: 'HTTP' },
];
const METHOD_OPTIONS = ROUTE_METHODS.map((method) => ({ value: method, label: method }));

interface IntegrationRowProps {
  integration: IntegrationDraft;
  number: number;
  errors: ConfigureErrors['integrations'][number];
  onChange: (changes: Partial<IntegrationDraft>) => void;
  onRemove: () => void;
}

/** Built without a capture: the captured step 1 shows the section with no integration. */
function IntegrationRow({ integration, number, errors, onChange, onRemove }: IntegrationRowProps) {
  const selectedType =
    INTEGRATION_TYPE_OPTIONS.find((option) => option.value === integration.type) ?? null;

  return (
    <Grid gridDefinition={[{ colspan: 3 }, { colspan: 7 }, { colspan: 2 }]}>
      <FormField label="Integration type">
        <Select
          selectedOption={selectedType}
          options={INTEGRATION_TYPE_OPTIONS}
          ariaLabel={`Integration type ${number}`}
          onChange={({ detail }) =>
            onChange({ type: detail.selectedOption.value as IntegrationType })
          }
        />
      </FormField>
      {integration.type === 'lambda' ? (
        <LambdaFunctionField
          value={integration.functionArn}
          errorText={errors.function}
          ariaLabel={`Lambda function ${number}`}
          onChange={(functionArn) => onChange({ functionArn })}
        />
      ) : (
        <Grid gridDefinition={[{ colspan: 4 }, { colspan: 8 }]}>
          <FormField label="Method">
            <Select
              selectedOption={{ value: integration.method, label: integration.method }}
              options={METHOD_OPTIONS}
              ariaLabel={`Method ${number}`}
              onChange={({ detail }) => onChange({ method: detail.selectedOption.value ?? '' })}
            />
          </FormField>
          <FormField label="URL endpoint" errorText={errors.url}>
            <Input
              value={integration.url}
              placeholder="https://example.com"
              ariaLabel={`URL endpoint ${number}`}
              onChange={({ detail }) => onChange({ url: detail.value })}
            />
          </FormField>
        </Grid>
      )}
      <Box padding={{ top: 'l' }}>
        <Button formAction="none" ariaLabel={`Remove integration ${number}`} onClick={onRemove}>
          Remove
        </Button>
      </Box>
    </Grid>
  );
}

interface ConfigureApiStepProps {
  values: HttpApiWizardValues;
  errors: ConfigureErrors;
  onChange: (changes: Partial<HttpApiWizardValues>) => void;
}

export function ConfigureApiStep({ values, errors, onChange }: ConfigureApiStepProps) {
  function changeIntegration(index: number, changes: Partial<IntegrationDraft>): void {
    onChange({
      integrations: values.integrations.map((integration, integrationIndex) =>
        integrationIndex === index ? { ...integration, ...changes } : integration,
      ),
    });
  }

  return (
    <Container header={<Header variant="h2">API details</Header>}>
      <SpaceBetween size="l">
        <FormField
          label="API name"
          description="An HTTP API must have a name. The name is a non-unique value you use to identify and organize your APIs. To programmatically refer to this API, use the API ID that API Gateway generates for you."
          errorText={errors.name}
        >
          <Input
            value={values.name}
            ariaLabel="API name"
            onChange={({ detail }) => onChange({ name: detail.value })}
          />
        </FormField>
        <FormField
          label="IP address type"
          info={<InfoLink topic="IP address type" />}
          description="Select the type of IP addresses that can invoke the default endpoint for your API. You don’t need to redeploy your API for the update to take effect."
        >
          <RadioGroup
            value={values.ipAddressType}
            items={[
              { value: 'ipv4', label: 'IPv4', description: 'Includes only IPv4 addresses.' },
              {
                value: 'dualstack',
                label: 'Dualstack',
                description: 'Includes IPv4 and IPv6 addresses.',
              },
            ]}
            onChange={({ detail }) => onChange({ ipAddressType: detail.value as IpAddressType })}
          />
        </FormField>
        <SpaceBetween size="m">
          <Header
            variant="h3"
            counter={`(${values.integrations.length})`}
            info={<InfoLink topic="Integrations" />}
            description="Specify the backend services that your API will communicate with. These are called integrations. For a Lambda integration, API Gateway invokes the Lambda function and responds with the response from the function. For an HTTP integration, API Gateway sends the request to the URL that you specify and returns the response from the URL."
          >
            Integrations
          </Header>
          {values.integrations.map((integration, index) => (
            <IntegrationRow
              key={integration.key}
              integration={integration}
              number={index + 1}
              errors={errors.integrations[index] ?? {}}
              onChange={(changes) => changeIntegration(index, changes)}
              onRemove={() =>
                onChange({
                  integrations: values.integrations.filter(
                    (_integration, integrationIndex) => integrationIndex !== index,
                  ),
                })
              }
            />
          ))}
          <Box>
            <Button
              formAction="none"
              onClick={() =>
                onChange({ integrations: [...values.integrations, createEmptyIntegration()] })
              }
            >
              Add integration
            </Button>
          </Box>
        </SpaceBetween>
      </SpaceBetween>
    </Container>
  );
}
