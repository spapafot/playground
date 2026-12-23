import Alert from '@cloudscape-design/components/alert';
import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';

import { InfoLink } from '../../../components/InfoLink';
import { NamespaceField } from '../cloud-map/NamespaceField';
import {
  toEndpoint,
  type EndpointValues,
  type NamedPort,
  type ServiceConnectErrors,
  type ServiceConnectMode,
} from './service-connect-model';
import type { ServiceConnectForm } from './use-service-connect-form';

const MODE_ITEMS: { value: ServiceConnectMode; label: string; description: string }[] = [
  {
    value: 'client',
    label: 'Client side only',
    description: 'For a service that only calls the other services in the namespace.',
  },
  {
    value: 'server',
    label: 'Client and server',
    description:
      'For a service that also offers its own ports to the other services in the namespace.',
  },
];

const OTHER_SETTINGS_TEXT =
  'This endpoint has settings without a field here, such as timeouts, a port override or further aliases. They go when you choose another port alias.';

function toPortOption({ name, containerPort }: NamedPort) {
  return { value: name, label: name, description: `Container port ${containerPort}` };
}

interface EndpointsEditorProps {
  form: ServiceConnectForm;
  errors: ServiceConnectErrors;
}

function EndpointsEditor({ form, errors }: EndpointsEditorProps) {
  const { ports } = form;
  const { endpoints, namespace } = form.values;

  function changeRow(index: number, changes: Partial<EndpointValues>): void {
    form.change({
      endpoints: endpoints.map((endpoint, row) =>
        row === index ? { ...endpoint, ...changes } : endpoint,
      ),
    });
  }

  function addRow(): void {
    const unused = ports.find(({ name }) => !endpoints.some(({ portName }) => portName === name));
    form.change({ endpoints: [...endpoints, toEndpoint(unused)] });
  }

  return (
    <AttributeEditor<EndpointValues>
      items={endpoints}
      addButtonText="Add port mapping"
      removeButtonText="Remove"
      removeButtonAriaLabel={(endpoint) => `Remove ${endpoint.portName ?? 'port mapping'}`}
      disableAddButton={endpoints.length >= ports.length}
      empty="No port mappings."
      onAddButtonClick={addRow}
      onRemoveButtonClick={({ detail }) =>
        form.change({ endpoints: endpoints.filter((_endpoint, row) => row !== detail.itemIndex) })
      }
      definition={[
        {
          label: 'Port alias',
          errorText: (_endpoint, index) => errors.rows[index]?.portName,
          constraintText: ({ hasOtherSettings }) => hasOtherSettings && OTHER_SETTINGS_TEXT,
          control: (endpoint, index) => (
            <Select
              ariaLabel={`Port alias ${index + 1}`}
              placeholder="Choose a port"
              options={ports.map(toPortOption)}
              selectedOption={
                ports.map(toPortOption).find(({ value }) => value === endpoint.portName) ?? null
              }
              onChange={({ detail }) => {
                const port = ports.find(({ name }) => name === detail.selectedOption.value);
                changeRow(index, { portName: port?.name ?? null, port: toEndpoint(port).port });
              }}
            />
          ),
        },
        {
          label: (
            <>
              Discovery name - <i>optional</i>
            </>
          ),
          errorText: (_endpoint, index) => errors.rows[index]?.discoveryName,
          control: (endpoint, index) => (
            <Input
              ariaLabel={`Discovery name ${index + 1}`}
              value={endpoint.discoveryName}
              placeholder={endpoint.portName ?? undefined}
              onChange={({ detail }) => changeRow(index, { discoveryName: detail.value.trim() })}
            />
          ),
        },
        {
          label: (
            <>
              DNS name - <i>optional</i>
            </>
          ),
          errorText: (_endpoint, index) => errors.rows[index]?.dnsName,
          control: (endpoint, index) => {
            const name = endpoint.discoveryName || endpoint.portName;
            return (
              <Input
                ariaLabel={`DNS name ${index + 1}`}
                value={endpoint.dnsName}
                placeholder={name && namespace ? `${name}.${namespace}` : undefined}
                onChange={({ detail }) => changeRow(index, { dnsName: detail.value.trim() })}
              />
            );
          },
        },
        {
          label: (
            <>
              Port - <i>optional</i>
            </>
          ),
          errorText: (_endpoint, index) => errors.rows[index]?.port,
          control: (endpoint, index) => (
            <Input
              ariaLabel={`Port ${index + 1}`}
              inputMode="numeric"
              value={endpoint.port}
              onChange={({ detail }) => changeRow(index, { port: detail.value })}
            />
          ),
        },
      ]}
    />
  );
}

function ServiceConnectFields({ form, errors }: EndpointsEditorProps) {
  const { values, change, ports } = form;
  return (
    <SpaceBetween size="l">
      <FormField label="Service Connect configuration">
        <RadioGroup
          ariaLabel="Service Connect configuration"
          value={values.mode}
          items={MODE_ITEMS}
          onChange={({ detail }) => change({ mode: detail.value as ServiceConnectMode })}
        />
      </FormField>
      <NamespaceField
        label="Namespace"
        ariaLabel="Namespace"
        description="The services that call each other share a namespace. The cluster's default namespace is chosen at first."
        value={values.namespace}
        errorText={errors.namespace}
        onChange={(namespace) => change({ namespace })}
      />
      {values.mode === 'server' && ports.length === 0 && (
        <Alert type="warning">
          The task definition has no named port mapping. Create a revision whose port mapping has a
          port name, then choose that revision here.
        </Alert>
      )}
      {values.mode === 'server' && (
        <FormField
          label="Port mappings"
          description="The other services call the DNS name and the port. They reach the container port of the port alias. An endpoint without a port has no client alias."
          errorText={errors.endpoints}
          stretch
        >
          <EndpointsEditor form={form} errors={errors} />
        </FormField>
      )}
    </SpaceBetween>
  );
}

/** "Service Connect" of Create service and Update service, built without a capture. */
export function ServiceConnectSection({ form, errors }: EndpointsEditorProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Service Connect" />}
          description="Let the services of a namespace call each other by name."
        >
          Service Connect - <i>optional</i>
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Toggle
          checked={form.values.enabled}
          onChange={({ detail }) => form.change({ enabled: detail.checked })}
        >
          Use Service Connect
        </Toggle>
        {form.values.enabled && <ServiceConnectFields form={form} errors={errors} />}
      </SpaceBetween>
    </Container>
  );
}
