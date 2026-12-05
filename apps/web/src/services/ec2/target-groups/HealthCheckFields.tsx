import Button from '@cloudscape-design/components/button';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { validatePort } from '../load-balancers/listener-protocols';
import type { HealthCheckInput, TargetGroupHealthCheck } from './target-group-types';

const TRAFFIC_PORT = 'traffic-port';
const MIN_THRESHOLD = 2;
const MAX_THRESHOLD = 10;
const MIN_TIMEOUT = 2;
const MAX_TIMEOUT = 120;
const MIN_INTERVAL = 5;
const MAX_INTERVAL = 300;
const MAX_PATH_LENGTH = 1024;

export interface HealthCheckDraft {
  protocol: string;
  path: string;
  portMode: 'traffic-port' | 'override';
  port: string;
  healthyThreshold: string;
  unhealthyThreshold: string;
  timeout: string;
  interval: string;
  successCodes: string;
}

export type HealthCheckErrors = Partial<Record<keyof HealthCheckDraft, string>>;

function isHttp(protocol: string): boolean {
  return protocol === 'HTTP' || protocol === 'HTTPS';
}

/** The health check protocols for a target group protocol. */
export function healthCheckProtocols(targetGroupProtocol: string): readonly string[] {
  return isHttp(targetGroupProtocol) ? ['HTTP', 'HTTPS'] : ['TCP', 'HTTP', 'HTTPS'];
}

/** The console's defaults: the captured HTTP values, and the emulator's for TCP-style groups. */
export function defaultHealthCheck(targetGroupProtocol: string): HealthCheckDraft {
  const http = isHttp(targetGroupProtocol);
  return {
    protocol: http ? targetGroupProtocol : 'TCP',
    path: '/',
    portMode: TRAFFIC_PORT,
    port: '',
    healthyThreshold: '5',
    unhealthyThreshold: '2',
    timeout: http ? '5' : '10',
    interval: '30',
    successCodes: '200',
  };
}

export function toHealthCheckDraft(healthCheck: TargetGroupHealthCheck): HealthCheckDraft {
  const override = healthCheck.port !== null && healthCheck.port !== TRAFFIC_PORT;
  return {
    protocol: healthCheck.protocol ?? 'TCP',
    path: healthCheck.path ?? '/',
    portMode: override ? 'override' : TRAFFIC_PORT,
    port: override ? (healthCheck.port ?? '') : '',
    healthyThreshold: String(healthCheck.healthyThreshold ?? ''),
    unhealthyThreshold: String(healthCheck.unhealthyThreshold ?? ''),
    timeout: String(healthCheck.timeout ?? ''),
    interval: String(healthCheck.interval ?? ''),
    successCodes: healthCheck.successCodes ?? '200',
  };
}

export function toHealthCheckInput(draft: HealthCheckDraft): HealthCheckInput {
  const http = isHttp(draft.protocol);
  return {
    protocol: draft.protocol,
    port: draft.portMode === TRAFFIC_PORT ? TRAFFIC_PORT : draft.port,
    path: http ? draft.path.trim() : undefined,
    healthyThreshold: Number(draft.healthyThreshold),
    unhealthyThreshold: Number(draft.unhealthyThreshold),
    timeout: Number(draft.timeout),
    interval: Number(draft.interval),
    successCodes: http ? draft.successCodes.trim() : undefined,
  };
}

function wholeNumberIn(text: string, min: number, max: number): boolean {
  const value = Number(text);
  return text.trim() !== '' && Number.isInteger(value) && value >= min && value <= max;
}

export function validateHealthCheck(draft: HealthCheckDraft): HealthCheckErrors {
  const errors: HealthCheckErrors = {};
  if (isHttp(draft.protocol)) {
    const path = draft.path.trim();
    if (!path.startsWith('/') || path.length > MAX_PATH_LENGTH) {
      errors.path = 'The path must start with / and have up to 1024 characters.';
    }
    if (!draft.successCodes.trim()) errors.successCodes = 'Enter the success codes, such as 200.';
  }
  if (draft.portMode === 'override') {
    const portError = validatePort(draft.port);
    if (portError) errors.port = portError;
  }
  if (!wholeNumberIn(draft.healthyThreshold, MIN_THRESHOLD, MAX_THRESHOLD)) {
    errors.healthyThreshold = 'Enter a number from 2 to 10.';
  }
  if (!wholeNumberIn(draft.unhealthyThreshold, MIN_THRESHOLD, MAX_THRESHOLD)) {
    errors.unhealthyThreshold = 'Enter a number from 2 to 10.';
  }
  if (!wholeNumberIn(draft.timeout, MIN_TIMEOUT, MAX_TIMEOUT)) {
    errors.timeout = 'Enter a number of seconds from 2 to 120.';
  }
  if (!wholeNumberIn(draft.interval, MIN_INTERVAL, MAX_INTERVAL)) {
    errors.interval = 'Enter a number of seconds from 5 to 300.';
  }
  if (!errors.timeout && !errors.interval && Number(draft.timeout) >= Number(draft.interval)) {
    errors.timeout = 'The timeout must be less than the interval.';
  }
  return errors;
}

interface HealthCheckFieldsProps {
  /** The target group's protocol, which decides the health check protocols offered. */
  targetGroupProtocol: string;
  value: HealthCheckDraft;
  onChange: (value: HealthCheckDraft) => void;
  errors: HealthCheckErrors;
}

/** The "Health checks" fields of Create target group and of "Edit health check settings". */
export function HealthCheckFields({
  targetGroupProtocol,
  value,
  onChange,
  errors,
}: HealthCheckFieldsProps) {
  const update = (changes: Partial<HealthCheckDraft>) => onChange({ ...value, ...changes });
  const defaults = defaultHealthCheck(targetGroupProtocol);
  const isDefault = JSON.stringify(value) === JSON.stringify(defaults);
  const advancedErrors = Boolean(
    errors.port ||
    errors.healthyThreshold ||
    errors.unhealthyThreshold ||
    errors.timeout ||
    errors.interval ||
    errors.successCodes,
  );
  return (
    <SpaceBetween size="l">
      <FormField label="Health check protocol" controlId="health-check-protocol">
        <Select
          controlId="health-check-protocol"
          options={healthCheckProtocols(targetGroupProtocol).map((protocol) => ({
            value: protocol,
            label: protocol,
          }))}
          selectedOption={{ value: value.protocol, label: value.protocol }}
          onChange={({ detail }) =>
            update({ protocol: detail.selectedOption.value ?? value.protocol })
          }
        />
      </FormField>
      {isHttp(value.protocol) && (
        <FormField
          label="Health check path"
          controlId="health-check-path"
          description='Use the default path of "/" to perform health checks on the root, or specify a custom path if preferred.'
          constraintText="Up to 1024 characters allowed."
          errorText={errors.path}
        >
          <Input
            controlId="health-check-path"
            value={value.path}
            onChange={({ detail }) => update({ path: detail.value })}
          />
        </FormField>
      )}
      <ExpandableSection
        headerText="Advanced health check settings"
        defaultExpanded={advancedErrors}
        headerActions={
          <Button formAction="none" disabled={isDefault} onClick={() => onChange(defaults)}>
            Restore defaults
          </Button>
        }
      >
        <SpaceBetween size="l">
          <FormField
            label="Health check port"
            description="The port the load balancer uses when performing health checks on targets. By default, the health check port is the same as the target group's traffic port. However, you can specify a different port as an override."
            errorText={errors.port}
          >
            <SpaceBetween size="xs">
              <RadioGroup
                ariaLabel="Health check port"
                value={value.portMode}
                onChange={({ detail }) =>
                  update({ portMode: detail.value as HealthCheckDraft['portMode'] })
                }
                items={[
                  { value: TRAFFIC_PORT, label: 'Traffic port' },
                  { value: 'override', label: 'Override' },
                ]}
              />
              {value.portMode === 'override' && (
                <Input
                  ariaLabel="Health check override port"
                  type="number"
                  inputMode="numeric"
                  value={value.port}
                  onChange={({ detail }) => update({ port: detail.value })}
                />
              )}
            </SpaceBetween>
          </FormField>
          <FormField
            label="Healthy threshold"
            controlId="health-check-healthy-threshold"
            description="The number of consecutive health checks successes required before considering an unhealthy target healthy."
            constraintText="2-10"
            errorText={errors.healthyThreshold}
          >
            <Input
              controlId="health-check-healthy-threshold"
              type="number"
              inputMode="numeric"
              value={value.healthyThreshold}
              onChange={({ detail }) => update({ healthyThreshold: detail.value })}
            />
          </FormField>
          <FormField
            label="Unhealthy threshold"
            controlId="health-check-unhealthy-threshold"
            description="The number of consecutive health check failures required before considering a target unhealthy."
            constraintText="2-10"
            errorText={errors.unhealthyThreshold}
          >
            <Input
              controlId="health-check-unhealthy-threshold"
              type="number"
              inputMode="numeric"
              value={value.unhealthyThreshold}
              onChange={({ detail }) => update({ unhealthyThreshold: detail.value })}
            />
          </FormField>
          <FormField
            label="Timeout"
            controlId="health-check-timeout"
            description="The amount of time, in seconds, during which no response means a failed health check."
            constraintText="seconds, 2-120"
            errorText={errors.timeout}
          >
            <Input
              controlId="health-check-timeout"
              type="number"
              inputMode="numeric"
              value={value.timeout}
              onChange={({ detail }) => update({ timeout: detail.value })}
            />
          </FormField>
          <FormField
            label="Interval"
            controlId="health-check-interval"
            description="The approximate amount of time between health checks of an individual target"
            constraintText="seconds, 5-300"
            errorText={errors.interval}
          >
            <Input
              controlId="health-check-interval"
              type="number"
              inputMode="numeric"
              value={value.interval}
              onChange={({ detail }) => update({ interval: detail.value })}
            />
          </FormField>
          {isHttp(value.protocol) && (
            <FormField
              label="Success codes"
              controlId="health-check-success-codes"
              description='The HTTP codes to use when checking for a successful response from a target. You can specify multiple values (for example, "200,202") or a range of values (for example, "200-299").'
              errorText={errors.successCodes}
            >
              <Input
                controlId="health-check-success-codes"
                value={value.successCodes}
                onChange={({ detail }) => update({ successCodes: detail.value })}
              />
            </FormField>
          )}
        </SpaceBetween>
      </ExpandableSection>
    </SpaceBetween>
  );
}
