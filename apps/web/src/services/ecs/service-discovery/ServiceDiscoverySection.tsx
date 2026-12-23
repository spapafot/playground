import Alert from '@cloudscape-design/components/alert';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Toggle from '@cloudscape-design/components/toggle';
import { useId } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { NamespaceField } from '../cloud-map/NamespaceField';
import {
  HTTP_NAMESPACE_TYPE,
  type DiscoveryRecordType,
  type DiscoveryServiceMode,
  type ServiceDiscoveryErrors,
} from './service-discovery-model';
import type { DiscoveryServiceSummary } from './service-discovery-queries';
import type { ServiceDiscoveryForm } from './use-service-discovery-form';

const SELECT_MIN_WIDTH_PX = 420;
const MODE_ITEMS: { value: DiscoveryServiceMode; label: string }[] = [
  { value: 'new', label: 'Create new service discovery service' },
  { value: 'existing', label: 'Select existing service discovery service' },
];
const RECORD_TYPE_OPTIONS: { value: DiscoveryRecordType; label: string; description: string }[] = [
  { value: 'A', label: 'A', description: 'The private IP address of each task' },
  { value: 'SRV', label: 'SRV', description: 'The private IP address and a port of each task' },
];

interface ServiceDiscoveryFieldsProps {
  form: ServiceDiscoveryForm;
  errors: ServiceDiscoveryErrors;
}

function toServiceOption({ id, name, namespaceName, recordTypes }: DiscoveryServiceSummary) {
  return {
    value: id,
    label: `${name}.${namespaceName}`,
    description: `${recordTypes.length > 0 ? `${recordTypes.join(', ')} record` : 'API calls only'}, ${id}`,
  };
}

function NewServiceFields({ form, errors }: ServiceDiscoveryFieldsProps) {
  const { values, change } = form;
  return (
    <SpaceBetween size="l">
      <NamespaceField
        label="DNS namespace"
        ariaLabel="DNS namespace"
        description="The domain of the DNS name. A new one is a private DNS namespace in the VPC of the service."
        value={values.namespace}
        errorText={errors.namespace}
        excludedType={HTTP_NAMESPACE_TYPE}
        onChange={(namespace) => change({ namespace })}
      />
      <FormField
        label="Service discovery name"
        description="The first part of the DNS name."
        constraintText={
          values.name.trim() && values.namespace.trim()
            ? `DNS name: ${values.name.trim()}.${values.namespace.trim()}`
            : undefined
        }
        errorText={errors.name}
      >
        <Input
          ariaLabel="Service discovery name"
          value={values.name}
          onChange={({ detail }) => change({ name: detail.value })}
        />
      </FormField>
      <FormField label="DNS record type">
        <Select
          ariaLabel="DNS record type"
          options={RECORD_TYPE_OPTIONS}
          selectedOption={
            RECORD_TYPE_OPTIONS.find(({ value }) => value === values.recordType) ?? null
          }
          onChange={({ detail }) =>
            change({ recordType: detail.selectedOption.value as DiscoveryRecordType })
          }
        />
      </FormField>
      <FormField
        label="TTL"
        description="How long a resolver keeps the DNS record, in seconds."
        errorText={errors.ttl}
      >
        <Input
          ariaLabel="TTL"
          inputMode="numeric"
          value={values.ttl}
          onChange={({ detail }) => change({ ttl: detail.value })}
        />
      </FormField>
    </SpaceBetween>
  );
}

function ExistingServiceField({ form, errors }: ServiceDiscoveryFieldsProps) {
  const controlId = useId();
  const { values, change, discoveryServices } = form;
  const options = (discoveryServices.data ?? []).map(toServiceOption);
  return (
    <FormField
      label="Existing service discovery service"
      controlId={controlId}
      errorText={errors.existingId}
    >
      <SpaceBetween direction="horizontal" size="xs" alignItems="center">
        <div style={{ minWidth: SELECT_MIN_WIDTH_PX }}>
          <Select
            controlId={controlId}
            placeholder="Choose a service discovery service"
            empty="No service discovery services"
            filteringType="auto"
            options={options}
            selectedOption={options.find(({ value }) => value === values.existingId) ?? null}
            onChange={({ detail }) => change({ existingId: detail.selectedOption.value ?? null })}
            {...lookupStatusProps(discoveryServices, 'Loading service discovery services')}
          />
        </div>
        <Button
          iconName="refresh"
          ariaLabel="Refresh service discovery services"
          formAction="none"
          onClick={() => void discoveryServices.refetch()}
        />
      </SpaceBetween>
    </FormField>
  );
}

function ServiceDiscoveryFields({ form, errors }: ServiceDiscoveryFieldsProps) {
  const { values, change, containerPorts } = form;
  return (
    <SpaceBetween size="l">
      <Alert type="info">
        The tasks register in AWS Cloud Map, where the API finds them. On the emulator the DNS name
        does not resolve inside a task. For calls between services, use Service Connect.
      </Alert>
      <FormField label="Service discovery service">
        <RadioGroup
          ariaLabel="Service discovery service"
          value={values.mode}
          items={MODE_ITEMS}
          onChange={({ detail }) => change({ mode: detail.value as DiscoveryServiceMode })}
        />
      </FormField>
      {values.mode === 'new' ? (
        <NewServiceFields form={form} errors={errors} />
      ) : (
        <ExistingServiceField form={form} errors={errors} />
      )}
      {form.needsContainerPort && (
        <FormField
          label="Container port to register"
          description="The SRV record names this port."
          errorText={errors.containerPort}
        >
          <Select
            ariaLabel="Container port to register"
            placeholder="Choose a container port"
            empty="The task definition has no port mappings"
            options={containerPorts.map((value) => ({ value, label: value }))}
            selectedOption={
              values.containerPort === null
                ? null
                : { value: values.containerPort, label: values.containerPort }
            }
            onChange={({ detail }) =>
              change({ containerPort: detail.selectedOption.value ?? null })
            }
          />
        </FormField>
      )}
    </SpaceBetween>
  );
}

/** "Service discovery" of Create service and Update service, built without a capture. */
export function ServiceDiscoverySection({ form, errors }: ServiceDiscoveryFieldsProps) {
  return (
    <Container
      header={
        <Header
          variant="h2"
          info={<InfoLink topic="Service discovery" />}
          description="Register the tasks of this service under a DNS name in AWS Cloud Map."
        >
          Service discovery - <i>optional</i>
        </Header>
      }
    >
      <SpaceBetween size="l">
        <Toggle
          checked={form.values.enabled}
          onChange={({ detail }) => form.change({ enabled: detail.checked })}
        >
          Use service discovery
        </Toggle>
        {form.values.enabled && <ServiceDiscoveryFields form={form} errors={errors} />}
      </SpaceBetween>
    </Container>
  );
}
