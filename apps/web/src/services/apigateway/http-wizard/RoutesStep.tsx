import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';

import { InfoLink } from '../../../components/InfoLink';
import { ROUTE_METHODS } from '../apigateway-format';
import {
  createEmptyRoute,
  integrationLabel,
  type HttpApiWizardValues,
  type RouteDraft,
  type RouteErrors,
} from './http-wizard-model';

const METHOD_OPTIONS = ROUTE_METHODS.map((method) => ({ value: method, label: method }));

interface RoutesStepProps {
  values: HttpApiWizardValues;
  errors: RouteErrors[];
  onChange: (routes: RouteDraft[]) => void;
}

export function RoutesStep({ values, errors, onChange }: RoutesStepProps) {
  const integrationOptions: SelectProps.Option[] = values.integrations.map((integration) => ({
    value: integration.key,
    label: integrationLabel(integration),
  }));

  function changeRoute(index: number, changes: Partial<RouteDraft>): void {
    onChange(
      values.routes.map((route, routeIndex) =>
        routeIndex === index ? { ...route, ...changes } : route,
      ),
    );
  }

  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Configure routes" />}
          description="API Gateway uses routes to expose integrations to consumers of your API. Routes for HTTP APIs consist of two parts: an HTTP method and a resource path (e.g., GET /pets). You can define specific HTTP methods for your integration (GET, POST, PUT, PATCH, HEAD, OPTIONS, and DELETE) or use the ANY method to match all methods that you haven't defined on a given resource."
        >
          Configure routes
        </Header>
      }
    >
      <AttributeEditor
        items={values.routes}
        addButtonText="Add route"
        removeButtonText="Remove"
        removeButtonAriaLabel={() => 'Remove route'}
        empty="No routes"
        onAddButtonClick={() =>
          onChange([...values.routes, createEmptyRoute(values.integrations[0]?.key ?? null)])
        }
        onRemoveButtonClick={({ detail }) =>
          onChange(values.routes.filter((_route, index) => index !== detail.itemIndex))
        }
        gridLayout={[{ rows: [[2, 5, 5]], removeButton: { width: 'auto' } }]}
        definition={[
          {
            label: 'Method',
            control: (route, index) => (
              <Select
                selectedOption={{ value: route.method, label: route.method }}
                options={METHOD_OPTIONS}
                ariaLabel={`Method ${index + 1}`}
                onChange={({ detail }) =>
                  changeRoute(index, { method: detail.selectedOption.value ?? 'ANY' })
                }
              />
            ),
          },
          {
            label: 'Resource path',
            errorText: (_route, index) => errors[index]?.path,
            control: (route, index) => (
              <Input
                value={route.path}
                placeholder="/some/path/parts"
                ariaLabel={`Resource path ${index + 1}`}
                onChange={({ detail }) => changeRoute(index, { path: detail.value })}
              />
            ),
          },
          {
            label: 'Integration target',
            control: (route, index) => (
              <Select
                selectedOption={
                  integrationOptions.find((option) => option.value === route.integrationKey) ?? null
                }
                options={integrationOptions}
                placeholder="Choose an integration"
                empty="No integrations"
                ariaLabel={`Integration target ${index + 1}`}
                onChange={({ detail }) =>
                  changeRoute(index, { integrationKey: detail.selectedOption.value ?? null })
                }
              />
            ),
          },
        ]}
      />
    </Container>
  );
}
