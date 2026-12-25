import Checkbox from '@cloudscape-design/components/checkbox';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import Toggle from '@cloudscape-design/components/toggle';

import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { ROUTE_METHODS } from '../apigateway-format';
import {
  canAnswer,
  type IntegrationDraft,
  type IntegrationType,
  type RouteDraft,
  type RouteErrors,
  allowsMock,
} from './websocket-model';

const INTEGRATION_TYPE_OPTIONS: { value: IntegrationType; label: string; description: string }[] = [
  { value: 'lambda', label: 'Lambda', description: 'Invoke a Lambda function.' },
  { value: 'http', label: 'HTTP', description: 'Send the message to an HTTP endpoint.' },
  {
    value: 'mock',
    label: 'Mock',
    description: 'Answer with a fixed response, without a backend.',
  },
];
const CURRENT_INTEGRATION_OPTION = {
  value: 'other',
  label: 'Current integration',
  description: 'This dialog cannot change it. Choose another type to replace it.',
} as const;
// A WebSocket message is forwarded with one concrete method, so ANY does not apply
const METHOD_OPTIONS = ROUTE_METHODS.filter((method) => method !== 'ANY').map((method) => ({
  value: method,
  label: method,
}));

interface RouteIntegrationFieldsProps {
  route: RouteDraft;
  errors: RouteErrors;
  /** Tells apart the fields of several routes on one page. */
  labelSuffix?: string;
  onChange: (changes: Partial<RouteDraft>) => void;
}

/** Built without a capture: the integration a route invokes and whether it answers. */
export function RouteIntegrationFields({
  route,
  errors,
  labelSuffix = '',
  onChange,
}: RouteIntegrationFieldsProps) {
  const integration = route.integration;
  const typeOptions = [
    ...(integration.type === 'other' ? [CURRENT_INTEGRATION_OPTION] : []),
    ...INTEGRATION_TYPE_OPTIONS.filter(
      (option) => option.value !== 'mock' || allowsMock(route.routeKey),
    ),
  ];

  function changeIntegration(changes: Partial<IntegrationDraft>): void {
    onChange({ integration: { ...integration, ...changes } });
  }

  return (
    <SpaceBetween size="m">
      <FormField label="Integration type" errorText={errors.type}>
        <Select
          selectedOption={typeOptions.find((option) => option.value === integration.type) ?? null}
          options={typeOptions}
          invalid={errors.type !== undefined}
          ariaLabel={`Integration type${labelSuffix}`}
          onChange={({ detail }) =>
            changeIntegration({ type: detail.selectedOption.value as IntegrationType })
          }
        />
      </FormField>
      {integration.type === 'lambda' && (
        <SpaceBetween size="m">
          <LambdaFunctionField
            value={integration.functionArn}
            errorText={errors.function}
            ariaLabel={`Lambda function${labelSuffix}`}
            onChange={(functionArn) => changeIntegration({ functionArn })}
          />
          <Checkbox
            checked={integration.grantPermission}
            description="API Gateway needs a resource-based permission on the function to invoke it."
            onChange={({ detail }) => changeIntegration({ grantPermission: detail.checked })}
          >
            Grant API Gateway permission to invoke your Lambda function
          </Checkbox>
          <Toggle
            checked={integration.proxy}
            description="Sends the message to the function as it is and returns what the function answers. Turn it off to shape both with mapping templates."
            onChange={({ detail }) => changeIntegration({ proxy: detail.checked })}
          >
            Lambda proxy integration
          </Toggle>
          {!integration.proxy && (
            <SpaceBetween size="m">
              <FormField
                label="Request template"
                description="What the function gets. $input.json('$') is the whole message, $input.path('$.text') one field of it and $context.connectionId the connection."
                errorText={errors.requestTemplate}
              >
                <Textarea
                  value={integration.requestTemplate}
                  ariaLabel={`Request template${labelSuffix}`}
                  rows={3}
                  invalid={errors.requestTemplate !== undefined}
                  onChange={({ detail }) => changeIntegration({ requestTemplate: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <span>
                    Response template <i>- optional</i>
                  </span>
                }
                description="What the route sends back, with $input.path('$.field') reading the function's answer. Leave it empty to send the answer as it is."
                errorText={errors.responseTemplate}
              >
                <Textarea
                  value={integration.responseTemplate}
                  ariaLabel={`Response template${labelSuffix}`}
                  rows={3}
                  invalid={errors.responseTemplate !== undefined}
                  onChange={({ detail }) => changeIntegration({ responseTemplate: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          )}
        </SpaceBetween>
      )}
      {integration.type === 'http' && (
        <SpaceBetween size="m" direction="horizontal">
          <FormField label="HTTP method">
            <Select
              selectedOption={{ value: integration.method, label: integration.method }}
              options={METHOD_OPTIONS}
              ariaLabel={`HTTP method${labelSuffix}`}
              onChange={({ detail }) =>
                changeIntegration({ method: detail.selectedOption.value ?? 'POST' })
              }
            />
          </FormField>
          <FormField label="URL endpoint" errorText={errors.url}>
            <Input
              value={integration.url}
              placeholder="https://example.com"
              ariaLabel={`URL endpoint${labelSuffix}`}
              onChange={({ detail }) => changeIntegration({ url: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      )}
      {integration.type === 'mock' && (
        <FormField
          label="Response"
          description="What the route sends back when it answers the client. It is a mapping template: $input.path('$.text') reads a field of the message and $context.connectionId the connection."
          errorText={errors.responseBody}
        >
          <Textarea
            value={integration.responseBody}
            ariaLabel={`Response${labelSuffix}`}
            rows={3}
            onChange={({ detail }) => changeIntegration({ responseBody: detail.value })}
          />
        </FormField>
      )}
      {canAnswer(route.routeKey.trim()) && (
        <Checkbox
          checked={route.twoWay}
          description="Adds a route response, so the client receives what the integration returns."
          onChange={({ detail }) => onChange({ twoWay: detail.checked })}
        >
          Send the integration's response to the client
        </Checkbox>
      )}
    </SpaceBetween>
  );
}
