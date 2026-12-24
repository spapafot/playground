import Button from '@cloudscape-design/components/button';
import Checkbox from '@cloudscape-design/components/checkbox';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import FormField from '@cloudscape-design/components/form-field';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { validatePort } from '../load-balancers/listener-protocols';
import type { HealthCheckInput, TargetGroupHealthCheck } from './target-group-types';
import { isWholeNumberIn } from '../shared/whole-number';

const TRAFFIC_PORT = 'traffic-port';
const MIN_THRESHOLD = 2;
const MAX_THRESHOLD = 10;
const MIN_TIMEOUT = 2;
const MAX_TIMEOUT = 120;
const MIN_INTERVAL = 5;
const MAX_INTERVAL = 300;
const MAX_PATH_LENGTH = 1024;
const HTTP_PROTOCOLS = ['HTTP', 'HTTPS'];
// The defaults of CreateTargetGroup for gRPC groups, and for Network and Gateway Load Balancers
const GRPC_PATH = '/AWS.ALB/healthcheck';
const GRPC_SUCCESS_CODES = '12';
const NETWORK_SUCCESS_CODES = '200-399';

/** What decides the health check settings a target group can have. */
export interface HealthCheckTarget {
  targetType: string | null;
  /** The protocol of the target group; a Lambda group has none. */
  protocol: string | null;
  /** HTTP1, HTTP2 or GRPC. Only HTTP and HTTPS groups use it. */
  protocolVersion?: string | null;
}

export interface HealthCheckDraft {
  /** Only a Lambda target group can turn its health checks off. */
  enabled: boolean;
  /** null for a Lambda target group, which is checked by invoking the function. */
  protocol: string | null;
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

function isHttp(protocol: string | null): boolean {
  return protocol !== null && HTTP_PROTOCOLS.includes(protocol);
}

/** Whether an Application Load Balancer sends the group HTTP requests; a function gets events. */
function sendsHttp(target: HealthCheckTarget): boolean {
  return target.targetType !== 'lambda' && isHttp(target.protocol);
}

/** A gRPC check calls a method and compares its gRPC code, not an HTTP code. */
export function isGrpc(target: HealthCheckTarget): boolean {
  return sendsHttp(target) && target.protocolVersion === 'GRPC';
}

/** The codes that count as success depend on the load balancer that sends the check. */
function successCodeRange(target: HealthCheckTarget): { min: number; max: number } {
  if (isGrpc(target)) return { min: 0, max: 99 };
  if (target.targetType === 'lambda' || sendsHttp(target)) return { min: 200, max: 499 };
  return { min: 200, max: target.protocol === 'GENEVE' ? 399 : 599 };
}

/** HTTP checks and the check of a function ask for a path and compare the status code. */
function hasPath(draft: HealthCheckDraft): boolean {
  return draft.protocol === null || isHttp(draft.protocol);
}

/** The health check protocols a target group offers. A load balancer is only checked by HTTP. */
export function healthCheckProtocols(target: HealthCheckTarget): readonly string[] {
  const isHttpOnly = target.targetType === 'alb' || isHttp(target.protocol);
  return isHttpOnly ? HTTP_PROTOCOLS : ['TCP', ...HTTP_PROTOCOLS];
}

/** The console's defaults: the captured HTTP values, and the emulator's for the other groups. */
export function defaultHealthCheck(target: HealthCheckTarget): HealthCheckDraft {
  const defaults = {
    enabled: true,
    path: '/',
    portMode: TRAFFIC_PORT,
    port: '',
    healthyThreshold: '5',
    unhealthyThreshold: '2',
    interval: '30',
    successCodes: '200',
  } as const;
  if (isGrpc(target)) {
    return {
      ...defaults,
      path: GRPC_PATH,
      successCodes: GRPC_SUCCESS_CODES,
      protocol: target.protocol,
      timeout: '5',
    };
  }
  if (target.targetType === 'lambda') {
    return { ...defaults, enabled: false, protocol: null, timeout: '30', interval: '35' };
  }
  if (target.targetType === 'alb') {
    return { ...defaults, successCodes: NETWORK_SUCCESS_CODES, protocol: 'HTTP', timeout: '6' };
  }
  return isHttp(target.protocol)
    ? { ...defaults, protocol: target.protocol, timeout: '5' }
    : { ...defaults, successCodes: NETWORK_SUCCESS_CODES, protocol: 'TCP', timeout: '10' };
}

export function toHealthCheckDraft(
  healthCheck: TargetGroupHealthCheck,
  target: HealthCheckTarget,
): HealthCheckDraft {
  const defaults = defaultHealthCheck(target);
  const override = healthCheck.port !== null && healthCheck.port !== TRAFFIC_PORT;
  return {
    enabled: healthCheck.enabled,
    protocol: healthCheck.protocol,
    path: healthCheck.path ?? defaults.path,
    portMode: override ? 'override' : TRAFFIC_PORT,
    port: override ? (healthCheck.port ?? '') : '',
    healthyThreshold: String(healthCheck.healthyThreshold ?? ''),
    unhealthyThreshold: String(healthCheck.unhealthyThreshold ?? ''),
    timeout: String(healthCheck.timeout ?? ''),
    interval: String(healthCheck.interval ?? ''),
    successCodes: healthCheck.successCodes ?? defaults.successCodes,
  };
}

export function toHealthCheckInput(draft: HealthCheckDraft): HealthCheckInput {
  const thresholds = {
    path: hasPath(draft) ? draft.path.trim() : undefined,
    healthyThreshold: Number(draft.healthyThreshold),
    unhealthyThreshold: Number(draft.unhealthyThreshold),
    timeout: Number(draft.timeout),
    interval: Number(draft.interval),
    successCodes: hasPath(draft) ? draft.successCodes.replaceAll(' ', '') : undefined,
  };
  if (draft.protocol === null) return { ...thresholds, enabled: draft.enabled };
  return {
    ...thresholds,
    protocol: draft.protocol,
    port: draft.portMode === TRAFFIC_PORT ? TRAFFIC_PORT : draft.port,
  };
}

/** Only the settings that differ from the loaded ones. */
export function toHealthCheckChanges(
  draft: HealthCheckDraft,
  loadedDraft: HealthCheckDraft,
): Partial<HealthCheckInput> {
  const loaded = toHealthCheckInput(loadedDraft);
  return Object.fromEntries(
    Object.entries(toHealthCheckInput(draft)).filter(
      ([setting, value]) => value !== loaded[setting as keyof HealthCheckInput],
    ),
  );
}

/** Codes and ranges of codes, such as "200,202-299". */
function successCodesError(text: string, target: HealthCheckTarget): string | undefined {
  const { min, max } = successCodeRange(target);
  const isValid = text.split(',').every((part) => {
    const [first = '', last = first, ...rest] = part.split('-');
    const isRange = isWholeNumberIn(first, min, max) && isWholeNumberIn(last, min, max);
    return isRange && Number(first) <= Number(last) && rest.length === 0;
  });
  if (isValid) return undefined;
  return isGrpc(target)
    ? `Enter gRPC codes from ${min} to ${max}, such as 12 or 0-5.`
    : `Enter HTTP codes from ${min} to ${max}, such as 200 or 200-299.`;
}

export function validateHealthCheck(
  draft: HealthCheckDraft,
  target: HealthCheckTarget,
): HealthCheckErrors {
  const errors: HealthCheckErrors = {};
  if (hasPath(draft)) {
    const path = draft.path.trim();
    if (!path.startsWith('/') || path.length > MAX_PATH_LENGTH) {
      errors.path = 'The path must start with / and have up to 1024 characters.';
    }
    const codesError = successCodesError(draft.successCodes, target);
    if (codesError) errors.successCodes = codesError;
  }
  if (draft.portMode === 'override') {
    const portError = validatePort(draft.port);
    if (portError) errors.port = portError;
  }
  if (!isWholeNumberIn(draft.healthyThreshold, MIN_THRESHOLD, MAX_THRESHOLD)) {
    errors.healthyThreshold = 'Enter a number from 2 to 10.';
  }
  if (!isWholeNumberIn(draft.unhealthyThreshold, MIN_THRESHOLD, MAX_THRESHOLD)) {
    errors.unhealthyThreshold = 'Enter a number from 2 to 10.';
  }
  if (!isWholeNumberIn(draft.timeout, MIN_TIMEOUT, MAX_TIMEOUT)) {
    errors.timeout = 'Enter a number of seconds from 2 to 120.';
  }
  if (!isWholeNumberIn(draft.interval, MIN_INTERVAL, MAX_INTERVAL)) {
    errors.interval = 'Enter a number of seconds from 5 to 300.';
  }
  if (!errors.timeout && !errors.interval && Number(draft.timeout) >= Number(draft.interval)) {
    errors.timeout = 'The timeout must be less than the interval.';
  }
  return errors;
}

interface HealthCheckFieldsProps {
  target: HealthCheckTarget;
  value: HealthCheckDraft;
  onChange: (value: HealthCheckDraft) => void;
  errors: HealthCheckErrors;
}

/** The "Health checks" fields of Create target group and of "Edit health check settings". */
export function HealthCheckFields({ target, value, onChange, errors }: HealthCheckFieldsProps) {
  const update = (changes: Partial<HealthCheckDraft>) => onChange({ ...value, ...changes });
  const defaults = defaultHealthCheck(target);
  const resetValue = { ...defaults, enabled: value.enabled };
  const isDefault = JSON.stringify(value) === JSON.stringify(resetValue);
  const isLambda = value.protocol === null;
  const advancedErrors = Boolean(
    errors.port ||
    errors.healthyThreshold ||
    errors.unhealthyThreshold ||
    errors.timeout ||
    errors.interval ||
    errors.successCodes,
  );
  // Turning the checks off hides the fields, so it must not leave an invalid value in them
  const enabledField = isLambda && (
    <Checkbox
      checked={value.enabled}
      description="Every health check invokes the function."
      onChange={({ detail }) => onChange(detail.checked ? { ...value, enabled: true } : defaults)}
    >
      Enable health checks
    </Checkbox>
  );
  if (!value.enabled) return enabledField;

  return (
    <SpaceBetween size="l">
      {enabledField}
      {!isLambda && (
        <FormField label="Health check protocol" controlId="health-check-protocol">
          <Select
            controlId="health-check-protocol"
            options={healthCheckProtocols(target).map((protocol) => ({
              value: protocol,
              label: protocol,
            }))}
            selectedOption={{ value: value.protocol ?? '', label: value.protocol ?? '' }}
            onChange={({ detail }) =>
              update({ protocol: detail.selectedOption.value ?? value.protocol })
            }
          />
        </FormField>
      )}
      {hasPath(value) && (
        <FormField
          label="Health check path"
          controlId="health-check-path"
          description={
            isGrpc(target)
              ? 'The health check method, in the format /package.service/method.'
              : 'Use the default path of "/" to perform health checks on the root, or specify a custom path if preferred.'
          }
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
          <Button formAction="none" disabled={isDefault} onClick={() => onChange(resetValue)}>
            Restore defaults
          </Button>
        }
      >
        <SpaceBetween size="l">
          {!isLambda && (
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
          )}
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
          {hasPath(value) && (
            <FormField
              label="Success codes"
              controlId="health-check-success-codes"
              description={
                isGrpc(target)
                  ? 'The gRPC codes to use when checking for a successful response from a target. You can specify multiple values (for example, "0,1") or a range of values (for example, "0-5").'
                  : 'The HTTP codes to use when checking for a successful response from a target. You can specify multiple values (for example, "200,202") or a range of values (for example, "200-299").'
              }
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
