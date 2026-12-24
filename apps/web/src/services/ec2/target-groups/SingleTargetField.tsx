import Alert from '@cloudscape-design/components/alert';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { LambdaFunctionField } from '../../../components/LambdaFunctionField';
import { useListeners, useLoadBalancers } from '../load-balancers/load-balancers-queries';
import type { TargetInput } from './target-group-types';

const FUNCTION_ARN_PATTERN = /^arn:[\w-]+:lambda:[\w-]+:\d{12}:function:[\w-]+(?::[\w$-]+)?$/;

/** The target types whose groups hold one target. */
export type SingleTargetType = 'lambda' | 'alb';

export function isSingleTargetType(targetType: string | null): targetType is SingleTargetType {
  return targetType === 'lambda' || targetType === 'alb';
}

export function validateSingleTarget(targetType: SingleTargetType, id: string): string | undefined {
  if (targetType === 'alb') return id ? undefined : 'Choose a load balancer.';
  return FUNCTION_ARN_PATTERN.test(id.trim())
    ? undefined
    : 'Choose a function or enter a Lambda function ARN.';
}

/** A function has no port; a load balancer is reached on the port of its target group. */
export function toSingleTarget(
  targetType: SingleTargetType,
  id: string,
  port: number | null,
): TargetInput {
  return targetType === 'lambda' ? { id: id.trim() } : { id, port: port ?? undefined };
}

interface SingleTargetFieldProps {
  targetType: SingleTargetType;
  /** The VPC of the target group: a load balancer has to be in the same one. */
  vpcId: string | null;
  /** The port of the target group. */
  port: number | null;
  value: string;
  onChange: (id: string) => void;
  errorText?: string;
  isOptional?: boolean;
}

/** AWS refuses a load balancer without this listener; the emulator takes it and sends nothing. */
function MissingListenerWarning({ name, port }: { name: string; port: number }) {
  const listeners = useListeners(name);
  if (!listeners.data || listeners.data.some((listener) => listener.port === port)) return null;
  return (
    <Alert type="warning">
      {name} has no listener on port {port}, the port of the target group. Traffic does not reach it
      until you add one.
    </Alert>
  );
}

function LoadBalancerTargetField({
  vpcId,
  port,
  value,
  onChange,
  errorText,
  label,
}: Omit<SingleTargetFieldProps, 'targetType' | 'isOptional'> & { label: string }) {
  const loadBalancers = useLoadBalancers();
  const options = (loadBalancers.data ?? [])
    .filter((candidate) => candidate.type === 'application' && candidate.vpcId === vpcId)
    .map((candidate) => ({ value: candidate.arn ?? '', label: candidate.name }));
  const selected = options.find((option) => option.value === value) ?? null;
  return (
    <SpaceBetween size="m">
      <FormField
        label={label}
        controlId="single-target"
        description="An Application Load Balancer in the VPC of the target group."
        errorText={errorText}
      >
        <Select
          controlId="single-target"
          placeholder="Choose a load balancer"
          filteringType="auto"
          empty="No Application Load Balancers in this VPC"
          statusType={
            loadBalancers.isPending ? 'loading' : loadBalancers.error ? 'error' : 'finished'
          }
          loadingText="Loading load balancers"
          errorText={loadBalancers.error?.message}
          options={options}
          selectedOption={selected}
          onChange={({ detail }) => onChange(detail.selectedOption.value ?? '')}
        />
      </FormField>
      {selected && port !== null && <MissingListenerWarning name={selected.label} port={port} />}
    </SpaceBetween>
  );
}

/** Picks the one target of a Lambda or Application Load Balancer target group. */
export function SingleTargetField({
  targetType,
  isOptional = false,
  ...field
}: SingleTargetFieldProps) {
  const suffix = isOptional ? ' - optional' : '';
  if (targetType === 'alb') {
    return <LoadBalancerTargetField {...field} label={`Application Load Balancer${suffix}`} />;
  }
  return (
    <LambdaFunctionField
      label={`Lambda function${suffix}`}
      description="Choose a function or enter its ARN. Registering it gives the target group permission to invoke it."
      placeholder="Enter function ARN"
      value={field.value}
      onChange={field.onChange}
      errorText={field.errorText}
    />
  );
}
