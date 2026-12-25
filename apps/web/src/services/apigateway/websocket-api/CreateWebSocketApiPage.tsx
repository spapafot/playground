import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { apigatewayPaths } from '../apigateway-paths';
import type { IpAddressType } from '../apigateway-types';
import { useFormFlash } from '../../../shell/use-form-flash';
import { RouteIntegrationFields } from './RouteIntegrationFields';
import {
  type CreateWebSocketApiErrors,
  type CreateWebSocketApiValues,
  createInitialValues,
  createRouteDraft,
  hasErrors,
  PREDEFINED_ROUTE_KEYS,
  type RouteDraft,
  type RouteErrors,
  toCreateInput,
  validateCreateValues,
} from './websocket-model';
import { useCreateWebSocketApi } from './websocket-queries';

const NO_ERRORS: CreateWebSocketApiErrors = { routes: [] };

interface RouteEditorProps {
  route: RouteDraft;
  errors: RouteErrors;
  onChange: (changes: Partial<RouteDraft>) => void;
  onRemove: () => void;
}

function RouteEditor({ route, errors, onChange, onRemove }: RouteEditorProps) {
  const name = route.routeKey.trim() || 'custom route';
  return (
    <Container
      header={
        <Header
          variant="h3"
          actions={
            <Button formAction="none" ariaLabel={`Remove ${name}`} onClick={onRemove}>
              Remove
            </Button>
          }
        >
          {route.routeKey.trim() || 'Custom route'}
        </Header>
      }
    >
      <SpaceBetween size="m">
        {route.isCustom && (
          <FormField
            label="Route key"
            description="Messages whose route selection value equals this key go to this route."
            errorText={errors.routeKey}
          >
            <Input
              value={route.routeKey}
              placeholder="sendmessage"
              onChange={({ detail }) => onChange({ routeKey: detail.value })}
            />
          </FormField>
        )}
        <RouteIntegrationFields
          route={route}
          errors={errors}
          labelSuffix={` for ${name}`}
          onChange={onChange}
        />
      </SpaceBetween>
    </Container>
  );
}

/** Built without a capture: the console's five-step wizard on one page. */
export function CreateWebSocketApiPage() {
  const navigate = useNavigate();
  const flash = useFormFlash('apigateway-websocket-api-create-web-socket-api-page');
  const createApi = useCreateWebSocketApi();
  const [values, setValues] = useState<CreateWebSocketApiValues>(createInitialValues);
  const [showErrors, setShowErrors] = useState(false);
  const errors = showErrors ? validateCreateValues(values) : NO_ERRORS;
  const usedKeys = values.routes.map((route) => route.routeKey);

  function change(changes: Partial<CreateWebSocketApiValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function changeRoute(key: string, changes: Partial<RouteDraft>): void {
    change({
      routes: values.routes.map((route) => (route.key === key ? { ...route, ...changes } : route)),
    });
  }

  function addRoute(routeKey: string): void {
    change({ routes: [...values.routes, createRouteDraft(routeKey)] });
  }

  function submit(): void {
    setShowErrors(true);
    if (hasErrors(validateCreateValues(values))) return;
    const input = toCreateInput(values);
    createApi.mutate(input, {
      onSuccess: (api) => {
        flash.reportSuccess(`Successfully created API ${api.name} (${api.id}).`);
        navigate(apigatewayPaths.webSocketRoutes(api.id));
      },
      onError: (error) => flash.reportFailure(error, `Failed to create API ${input.name}`),
    });
  }

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Form
        header={<Header variant="h1">Create WebSocket API</Header>}
        actions={
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              formAction="none"
              variant="link"
              onClick={() => navigate(apigatewayPaths.createApi)}
            >
              Cancel
            </Button>
            <Button variant="primary" loading={createApi.isPending}>
              Create API
            </Button>
          </SpaceBetween>
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">API details</Header>}>
            <SpaceBetween size="l">
              <FormField label="API name" errorText={errors.name}>
                <Input
                  value={values.name}
                  placeholder="My WebSocket API"
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={
                  <span>
                    Description <i>- optional</i>
                  </span>
                }
              >
                <Input
                  value={values.description}
                  ariaLabel="Description"
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
              <FormField
                label="Route selection expression"
                description="Which property of each JSON message picks its route, such as $request.body.action."
                errorText={errors.routeSelectionExpression}
              >
                <Input
                  value={values.routeSelectionExpression}
                  onChange={({ detail }) => change({ routeSelectionExpression: detail.value })}
                />
              </FormField>
              <FormField label="IP address type">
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
                  onChange={({ detail }) =>
                    change({ ipAddressType: detail.value as IpAddressType })
                  }
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                counter={`(${values.routes.length})`}
                description="$connect and $disconnect run when a client connects and disconnects. Each message goes to the route whose key matches its route selection value, or to $default."
              >
                Routes
              </Header>
            }
          >
            <SpaceBetween size="l">
              {values.routes.map((route, index) => (
                <RouteEditor
                  key={route.key}
                  route={route}
                  errors={errors.routes[index] ?? {}}
                  onChange={(changes) => changeRoute(route.key, changes)}
                  onRemove={() =>
                    change({ routes: values.routes.filter((item) => item.key !== route.key) })
                  }
                />
              ))}
              <SpaceBetween direction="horizontal" size="xs">
                {PREDEFINED_ROUTE_KEYS.filter((key) => !usedKeys.includes(key)).map((key) => (
                  <Button key={key} formAction="none" onClick={() => addRoute(key)}>
                    {`Add ${key}`}
                  </Button>
                ))}
                <Button formAction="none" onClick={() => addRoute('')}>
                  Add custom route
                </Button>
              </SpaceBetween>
            </SpaceBetween>
          </Container>
          <Container header={<Header variant="h2">Stage</Header>}>
            <SpaceBetween size="l">
              <Checkbox
                checked={values.createStage}
                description="Clients connect to a stage's WebSocket URL."
                onChange={({ detail }) => change({ createStage: detail.checked })}
              >
                Create a stage
              </Checkbox>
              {values.createStage && (
                <SpaceBetween size="l">
                  <FormField label="Stage name" errorText={errors.stageName}>
                    <Input
                      value={values.stageName}
                      onChange={({ detail }) => change({ stageName: detail.value })}
                    />
                  </FormField>
                  <Toggle
                    checked={values.autoDeploy}
                    description="Deploys every change to the stage at once."
                    onChange={({ detail }) => change({ autoDeploy: detail.checked })}
                  >
                    Auto-deploy
                  </Toggle>
                </SpaceBetween>
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
