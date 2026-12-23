import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import Select, { type SelectProps } from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { validatePort } from './listener-protocols';
import type { ClassicHealthCheck } from './load-balancer-types';
import { isWholeNumberIn } from '../shared/whole-number';

const PING_PROTOCOLS = ['HTTP', 'HTTPS', 'TCP', 'SSL'];
const MIN_TIMEOUT = 2;
const MAX_TIMEOUT = 60;
const MIN_INTERVAL = 5;
const MAX_INTERVAL = 300;
const MIN_THRESHOLD = 2;
const MAX_THRESHOLD = 10;
const PING_TARGET_PATTERN = /^([A-Z]+):(\d+)(\/.*)?$/;

const THRESHOLD_OPTIONS: SelectProps.Option[] = Array.from(
  { length: MAX_THRESHOLD - MIN_THRESHOLD + 1 },
  (_, index) => ({ value: String(MIN_THRESHOLD + index), label: String(MIN_THRESHOLD + index) }),
);

export interface ClassicHealthCheckDraft {
  protocol: string;
  port: string;
  path: string;
  timeout: string;
  interval: string;
  unhealthyThreshold: string;
  healthyThreshold: string;
}

/** The Classic form's captured defaults: HTTP:80/index.html, 2 s timeout, 5 s interval, 2 and 10. */
export const DEFAULT_CLASSIC_HEALTH_CHECK: ClassicHealthCheckDraft = {
  protocol: 'HTTP',
  port: '80',
  path: '/index.html',
  timeout: '2',
  interval: '5',
  unhealthyThreshold: '2',
  healthyThreshold: '10',
};

function usesPath(protocol: string): boolean {
  return protocol === 'HTTP' || protocol === 'HTTPS';
}

export function pingTarget(draft: Pick<ClassicHealthCheckDraft, 'protocol' | 'port' | 'path'>) {
  return usesPath(draft.protocol)
    ? `${draft.protocol}:${draft.port}${draft.path.trim() || '/'}`
    : `${draft.protocol}:${draft.port}`;
}

export function toClassicHealthCheckDraft(
  healthCheck: ClassicHealthCheck,
): ClassicHealthCheckDraft {
  const match = PING_TARGET_PATTERN.exec(healthCheck.target);
  return {
    protocol: match?.[1] ?? DEFAULT_CLASSIC_HEALTH_CHECK.protocol,
    port: match?.[2] ?? DEFAULT_CLASSIC_HEALTH_CHECK.port,
    path: match?.[3] ?? '/',
    timeout: String(healthCheck.timeout),
    interval: String(healthCheck.interval),
    unhealthyThreshold: String(healthCheck.unhealthyThreshold),
    healthyThreshold: String(healthCheck.healthyThreshold),
  };
}

export function toClassicHealthCheck(draft: ClassicHealthCheckDraft): ClassicHealthCheck {
  return {
    target: pingTarget(draft),
    timeout: Number(draft.timeout),
    interval: Number(draft.interval),
    unhealthyThreshold: Number(draft.unhealthyThreshold),
    healthyThreshold: Number(draft.healthyThreshold),
  };
}

/** Only the settings that differ from the loaded ones. */
export function toClassicHealthCheckChanges(
  draft: ClassicHealthCheckDraft,
  loaded: ClassicHealthCheck | null,
): Partial<ClassicHealthCheck> {
  const next = toClassicHealthCheck(draft);
  return {
    target: next.target === loaded?.target ? undefined : next.target,
    timeout: next.timeout === loaded?.timeout ? undefined : next.timeout,
    interval: next.interval === loaded?.interval ? undefined : next.interval,
    unhealthyThreshold:
      next.unhealthyThreshold === loaded?.unhealthyThreshold ? undefined : next.unhealthyThreshold,
    healthyThreshold:
      next.healthyThreshold === loaded?.healthyThreshold ? undefined : next.healthyThreshold,
  };
}

export type ClassicHealthCheckErrors = Partial<Record<keyof ClassicHealthCheckDraft, string>>;

export function validateClassicHealthCheck(
  draft: ClassicHealthCheckDraft,
): ClassicHealthCheckErrors {
  const errors: ClassicHealthCheckErrors = {};
  const portError = validatePort(draft.port);
  if (portError) errors.port = portError;
  if (usesPath(draft.protocol) && !draft.path.trim().startsWith('/')) {
    errors.path = 'The ping path must start with /.';
  }
  if (!isWholeNumberIn(draft.timeout, MIN_TIMEOUT, MAX_TIMEOUT)) {
    errors.timeout = '2-60 seconds. Must be less than the health check interval.';
  }
  if (!isWholeNumberIn(draft.interval, MIN_INTERVAL, MAX_INTERVAL)) {
    errors.interval = '5-300 seconds. Must be greater than the health check response timeout.';
  }
  if (!errors.timeout && !errors.interval && Number(draft.timeout) >= Number(draft.interval)) {
    errors.timeout = 'The response timeout must be less than the health check interval.';
  }
  return errors;
}

interface ClassicHealthCheckFieldsProps {
  value: ClassicHealthCheckDraft;
  onChange: (value: ClassicHealthCheckDraft) => void;
  /** Shown after the first submit. */
  errors: ClassicHealthCheckErrors;
}

/** "Ping target" and "Advanced health check settings" of the Classic form and its edit modal. */
export function ClassicHealthCheckFields({
  value,
  onChange,
  errors,
}: ClassicHealthCheckFieldsProps) {
  const update = (changes: Partial<ClassicHealthCheckDraft>) => onChange({ ...value, ...changes });
  const isDefault = JSON.stringify(value) === JSON.stringify(DEFAULT_CLASSIC_HEALTH_CHECK);
  return (
    <SpaceBetween size="l">
      <FormField
        label="Ping target"
        description="The health check ping is sent using the protocol and port you specify. If using HTTP/HTTPS protocol, you must also provide the destination path."
        stretch
      >
        <SpaceBetween direction="horizontal" size="m">
          <FormField label="Ping protocol" controlId="classic-ping-protocol">
            <Select
              controlId="classic-ping-protocol"
              options={PING_PROTOCOLS.map((protocol) => ({ value: protocol, label: protocol }))}
              selectedOption={{ value: value.protocol, label: value.protocol }}
              onChange={({ detail }) =>
                update({ protocol: detail.selectedOption.value ?? value.protocol })
              }
            />
          </FormField>
          <FormField
            label="Ping port"
            controlId="classic-ping-port"
            constraintText="1-65535"
            errorText={errors.port}
          >
            <Input
              controlId="classic-ping-port"
              type="number"
              inputMode="numeric"
              value={value.port}
              onChange={({ detail }) => update({ port: detail.value })}
            />
          </FormField>
          {usesPath(value.protocol) && (
            <FormField label="Ping path" controlId="classic-ping-path" errorText={errors.path}>
              <Input
                controlId="classic-ping-path"
                value={value.path}
                onChange={({ detail }) => update({ path: detail.value })}
              />
            </FormField>
          )}
        </SpaceBetween>
      </FormField>
      <ExpandableSection
        headerText="Advanced health check settings"
        headerActions={
          <Button
            formAction="none"
            disabled={isDefault}
            onClick={() => onChange(DEFAULT_CLASSIC_HEALTH_CHECK)}
          >
            Restore defaults
          </Button>
        }
        defaultExpanded={Boolean(errors.timeout || errors.interval)}
      >
        <SpaceBetween size="l">
          <FormField
            label="Response timeout"
            controlId="classic-response-timeout"
            description="Time to wait for EC2 instances to respond to health checks."
            constraintText="2-60 seconds. Must be less than the health check interval."
            errorText={errors.timeout}
          >
            <Input
              controlId="classic-response-timeout"
              type="number"
              inputMode="numeric"
              value={value.timeout}
              onChange={({ detail }) => update({ timeout: detail.value })}
            />
          </FormField>
          <FormField
            label="Interval"
            controlId="classic-interval"
            description="Amount of time between health checks sent to EC2 instances."
            constraintText="5-300 seconds. Must be greater than the health check response timeout."
            errorText={errors.interval}
          >
            <Input
              controlId="classic-interval"
              type="number"
              inputMode="numeric"
              value={value.interval}
              onChange={({ detail }) => update({ interval: detail.value })}
            />
          </FormField>
          <FormField
            label="Unhealthy threshold"
            controlId="classic-unhealthy-threshold"
            description="Number of consecutive health check failures before declaring an EC2 instance unhealthy."
          >
            <Select
              controlId="classic-unhealthy-threshold"
              options={THRESHOLD_OPTIONS}
              selectedOption={{ value: value.unhealthyThreshold, label: value.unhealthyThreshold }}
              onChange={({ detail }) =>
                update({
                  unhealthyThreshold: detail.selectedOption.value ?? value.unhealthyThreshold,
                })
              }
            />
          </FormField>
          <FormField
            label="Healthy threshold"
            controlId="classic-healthy-threshold"
            description="Number of consecutive health check successes before declaring an EC2 instance healthy."
          >
            <Select
              controlId="classic-healthy-threshold"
              options={THRESHOLD_OPTIONS}
              selectedOption={{ value: value.healthyThreshold, label: value.healthyThreshold }}
              onChange={({ detail }) =>
                update({ healthyThreshold: detail.selectedOption.value ?? value.healthyThreshold })
              }
            />
          </FormField>
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}
