import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useId, type ReactNode } from 'react';

import { lookupStatusProps } from '../../ec2/components/network-select-status';
import { listenerLabel } from '../../ec2/load-balancers/load-balancer-format';
import { nameConstraint } from '../../ec2/load-balancers/LoadBalancerFormSections';
import {
  canCreateTargetGroup,
  LISTENER_PROTOCOLS,
  LOAD_BALANCER_TYPE_LABELS,
  matchingLoadBalancers,
  matchingTargetGroups,
  needsRule,
  type LoadBalancingErrors,
  type LoadBalancingField,
  type ResourceMode,
  type ServiceLoadBalancerType,
} from './load-balancing-model';
import type { LoadBalancingForm, LookupQuery } from './use-load-balancing-form';

interface TextFieldProps {
  form: LoadBalancingForm;
  errors: LoadBalancingErrors;
  field: LoadBalancingField;
  label: string;
  description?: ReactNode;
  constraintText?: ReactNode;
  isNumber?: boolean;
  placeholder?: string;
}

function TextField({
  form,
  errors,
  field,
  label,
  description,
  constraintText,
  isNumber = false,
  placeholder,
}: TextFieldProps) {
  return (
    <FormField
      label={label}
      description={description}
      constraintText={constraintText}
      errorText={errors[field]}
    >
      <Input
        ariaLabel={label}
        type={isNumber ? 'number' : 'text'}
        inputMode={isNumber ? 'numeric' : 'text'}
        value={form.values[field] ?? ''}
        placeholder={placeholder}
        invalid={Boolean(errors[field])}
        onChange={({ detail }) => form.change({ [field]: detail.value })}
      />
    </FormField>
  );
}

interface SelectFieldProps {
  form: LoadBalancingForm;
  errors: LoadBalancingErrors;
  field: LoadBalancingField;
  label: string;
  description?: ReactNode;
  options: SelectProps.Option[];
  placeholder: string;
  empty: string;
  query?: LookupQuery;
}

function SelectField({
  form,
  errors,
  field,
  label,
  description,
  options,
  placeholder,
  empty,
  query,
}: SelectFieldProps) {
  const controlId = useId();
  return (
    <FormField
      label={label}
      description={description}
      controlId={controlId}
      errorText={errors[field]}
    >
      <Select
        controlId={controlId}
        placeholder={placeholder}
        empty={empty}
        invalid={Boolean(errors[field])}
        options={options}
        selectedOption={options.find((option) => option.value === form.values[field]) ?? null}
        onChange={({ detail }) => form.change({ [field]: detail.selectedOption.value ?? null })}
        {...(query ? lookupStatusProps(query, 'Loading') : {})}
      />
    </FormField>
  );
}

interface ModeFieldProps {
  label: string;
  value: ResourceMode;
  onChange: (mode: ResourceMode) => void;
  newLabel: string;
  existingLabel: string;
  disabledMode?: ResourceMode;
  disabledReason?: string;
}

function ModeField({
  label,
  value,
  onChange,
  newLabel,
  existingLabel,
  disabledMode,
  disabledReason,
}: ModeFieldProps) {
  return (
    <FormField label={label}>
      <RadioGroup
        ariaLabel={label}
        value={value}
        onChange={({ detail }) => onChange(detail.value === 'existing' ? 'existing' : 'new')}
        items={[
          { value: 'new', label: newLabel },
          { value: 'existing', label: existingLabel },
        ].map((item) => ({
          ...item,
          disabled: item.value === disabledMode,
          description: item.value === disabledMode ? disabledReason : undefined,
        }))}
      />
    </FormField>
  );
}

function LoadBalancerFields({ form, errors }: FieldsProps) {
  const { values, change, lookups, queries } = form;
  const label = LOAD_BALANCER_TYPE_LABELS[values.type];
  return (
    <SpaceBetween size="l">
      <ModeField
        label={label}
        value={values.loadBalancerMode}
        onChange={(loadBalancerMode) => change({ loadBalancerMode })}
        newLabel="Create a new load balancer"
        existingLabel="Use an existing load balancer"
      />
      {values.loadBalancerMode === 'new' ? (
        <TextField
          form={form}
          errors={errors}
          field="newLoadBalancerName"
          label="Load balancer name"
          description="An internet-facing load balancer in the subnets and with the security groups of this service."
          constraintText={nameConstraint(values.newLoadBalancerName)}
        />
      ) : (
        <SelectField
          form={form}
          errors={errors}
          field="loadBalancerName"
          label="Load balancer"
          description={`Every ${label} in the VPC of this service.`}
          placeholder="Choose a load balancer"
          empty="No load balancers"
          query={queries.loadBalancers}
          options={matchingLoadBalancers(values, lookups).map((loadBalancer) => ({
            value: loadBalancer.name,
            label: loadBalancer.name,
            description: loadBalancer.dnsName ?? undefined,
          }))}
        />
      )}
    </SpaceBetween>
  );
}

function ListenerFields({ form, errors }: FieldsProps) {
  const { values, change, lookups, queries } = form;
  return (
    <SpaceBetween size="l">
      <ModeField
        label="Listener"
        value={values.listenerMode}
        onChange={(listenerMode) => change({ listenerMode })}
        newLabel="Create new listener"
        existingLabel="Use an existing listener"
        disabledMode={values.loadBalancerMode === 'new' ? 'existing' : undefined}
        disabledReason="A new load balancer has no listeners yet."
      />
      {values.listenerMode === 'new' ? (
        <TextField
          form={form}
          errors={errors}
          field="listenerPort"
          label="Listener port"
          description={`The load balancer accepts ${LISTENER_PROTOCOLS[values.type]} requests on this port.`}
          isNumber
        />
      ) : (
        <SelectField
          form={form}
          errors={errors}
          field="listenerId"
          label="Existing listener"
          placeholder="Choose a listener"
          empty="No listeners"
          query={values.loadBalancerName ? queries.listeners : undefined}
          options={lookups.listeners.map((listener) => ({
            value: listener.listenerId,
            label: listenerLabel(listener),
          }))}
        />
      )}
    </SpaceBetween>
  );
}

function TargetGroupFields({ form, errors }: FieldsProps) {
  const { values, change, lookups, queries } = form;
  return (
    <SpaceBetween size="l">
      <ModeField
        label="Target group"
        value={values.targetGroupMode}
        onChange={(targetGroupMode) => change({ targetGroupMode })}
        newLabel="Create new target group"
        existingLabel="Use an existing target group"
        disabledMode={canCreateTargetGroup(values) ? undefined : 'new'}
        disabledReason="A Network Load Balancer listener sends all its traffic to one target group."
      />
      {values.targetGroupMode === 'existing' ? (
        <SelectField
          form={form}
          errors={errors}
          field="targetGroupName"
          label="Target group name"
          description={
            values.listenerMode === 'existing'
              ? 'The target groups of this load balancer with target type IP.'
              : 'Target groups with target type IP that no other load balancer uses.'
          }
          placeholder="Choose a target group"
          empty="No target groups with target type IP"
          query={queries.targetGroups}
          options={matchingTargetGroups(values, lookups).map((group) => ({
            value: group.name,
            label: group.name,
            labelTag: `${group.protocol ?? ''}:${group.port ?? ''}`,
          }))}
        />
      ) : (
        <TextField
          form={form}
          errors={errors}
          field="newTargetGroupName"
          label="Target group name"
          description="Tasks register in this group with their IP address."
          constraintText={nameConstraint(values.newTargetGroupName)}
        />
      )}
      {values.targetGroupMode === 'new' && values.type === 'application' && (
        <TextField
          form={form}
          errors={errors}
          field="healthCheckPath"
          label="Health check path"
          description="A task is healthy when this path answers with the status 200."
        />
      )}
      {needsRule(values) && (
        <TextField
          form={form}
          errors={errors}
          field="pathPattern"
          label="Path pattern"
          description="The listener sends requests that match this path to the new target group."
          placeholder="/api/*"
        />
      )}
      {needsRule(values) && (
        <TextField
          form={form}
          errors={errors}
          field="priority"
          label="Evaluation order"
          description="Rules are evaluated from the lowest number to the highest."
          isNumber
        />
      )}
    </SpaceBetween>
  );
}

interface FieldsProps {
  form: LoadBalancingForm;
  errors: LoadBalancingErrors;
}

export function GracePeriodField({
  value,
  error,
  onChange,
}: {
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  return (
    <FormField
      label="Health check grace period"
      description="How long, in seconds, the service scheduler ignores failed health checks after a task starts."
      errorText={error}
    >
      <Input
        ariaLabel="Health check grace period"
        type="number"
        inputMode="numeric"
        value={value}
        invalid={Boolean(error)}
        onChange={({ detail }) => onChange(detail.value)}
      />
    </FormField>
  );
}

/** The fields that show once load balancing is on. */
export function LoadBalancingFields({ form, errors }: FieldsProps) {
  const { values, change, lookups, isPortBlocked } = form;
  const port = lookups.containerPorts.find((option) => option.value === values.containerPort);
  return (
    <SpaceBetween size="l">
      <FormField label="Load balancer type">
        <RadioGroup
          ariaLabel="Load balancer type"
          value={values.type}
          onChange={({ detail }) => change({ type: detail.value as ServiceLoadBalancerType })}
          items={[
            {
              value: 'application',
              label: LOAD_BALANCER_TYPE_LABELS.application,
              description: 'Makes routing decisions at the application layer (HTTP).',
            },
            {
              value: 'network',
              label: LOAD_BALANCER_TYPE_LABELS.network,
              description: 'Makes routing decisions at the transport layer (TCP).',
            },
          ]}
        />
      </FormField>
      <SelectField
        form={form}
        errors={errors}
        field="containerPort"
        label="Container"
        description="The container and port that receive the traffic."
        placeholder="Choose a container and port"
        empty="The task definition has no TCP port mappings"
        options={lookups.containerPorts.map(({ value, label }) => ({ value, label }))}
      />
      {isPortBlocked && port ? (
        <Alert type="warning" header="The load balancer can't reach the tasks">
          None of the security groups of this service lets TCP traffic in on port{' '}
          {port.containerPort}. Add an inbound rule for the port, or choose another security group.
        </Alert>
      ) : null}
      <GracePeriodField
        value={values.gracePeriod}
        error={errors.gracePeriod}
        onChange={(gracePeriod) => change({ gracePeriod })}
      />
      <LoadBalancerFields form={form} errors={errors} />
      <ListenerFields form={form} errors={errors} />
      <TargetGroupFields form={form} errors={errors} />
    </SpaceBetween>
  );
}
