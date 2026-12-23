import {
  type AutoScalingClient,
  GetPredictiveScalingForecastCommand,
  type PredefinedMetricPairType,
  type PredictiveScalingConfiguration,
  type PredictiveScalingMode,
} from '@aws-sdk/client-auto-scaling';

export const PREDICTIVE_SCALING = 'PredictiveScaling';
export const ALB_REQUEST_COUNT_PAIR = 'ALBRequestCount';

/** The predefined metric pairs: one metric for the load and one for the target value. */
export const PREDICTIVE_METRIC_TYPES = [
  'ASGCPUUtilization',
  'ASGNetworkIn',
  'ASGNetworkOut',
  ALB_REQUEST_COUNT_PAIR,
] as const satisfies readonly PredefinedMetricPairType[];

const HOUR_MS = 3_600_000;
/** Auto Scaling forecasts two days ahead. */
const FORECAST_HOURS = 48;

export interface PredictiveScalingSummary {
  /** The predefined metric pair; null for other metrics, which Playground cannot create. */
  metricType: string | null;
  resourceLabel: string | null;
  targetValue: number | null;
  /** Whether the forecast may scale the group, or is only shown. */
  scalesFromForecast: boolean;
  /** How long before the forecast hour the instances launch. */
  schedulingBufferSeconds: number | null;
  /**
   * How far, in percent of the forecast capacity, the maximum may rise above the forecast; null
   * keeps the maximum of the group.
   */
  maxCapacityBuffer: number | null;
}

export interface PredictivePolicyInput {
  policyType: typeof PREDICTIVE_SCALING;
  policyName: string;
  metricType: (typeof PREDICTIVE_METRIC_TYPES)[number];
  targetValue: number;
  scalesFromForecast: boolean;
  /** Without it Auto Scaling takes 300 seconds. */
  schedulingBufferSeconds?: number;
  maxCapacityBuffer?: number;
  /** Required for ALBRequestCount: the target group its load balancer forwards to. */
  targetGroupArn?: string;
}

/** Only what is present changes; null takes a value away. */
export interface PredictivePolicyChanges {
  policyType: typeof PREDICTIVE_SCALING;
  metricType?: PredictivePolicyInput['metricType'];
  /** Goes along with the metric type. */
  targetGroupArn?: string;
  targetValue?: number;
  scalesFromForecast?: boolean;
  schedulingBufferSeconds?: number | null;
  maxCapacityBuffer?: number | null;
}

interface ForecastPoint {
  timestamp: string;
  value: number;
}

/** The hours without a value are left out: before 24 hours of metric data there are none. */
export interface PolicyForecast {
  startTime: string;
  endTime: string;
  load: ForecastPoint[];
  capacity: ForecastPoint[];
}

export function toPredictiveScalingSummary(
  configuration: PredictiveScalingConfiguration,
): PredictiveScalingSummary {
  const specification = configuration.MetricSpecifications?.[0];
  const pair = specification?.PredefinedMetricPairSpecification;
  return {
    metricType: pair?.PredefinedMetricType ?? null,
    resourceLabel: pair?.ResourceLabel ?? null,
    targetValue: specification?.TargetValue ?? null,
    scalesFromForecast: configuration.Mode === 'ForecastAndScale',
    schedulingBufferSeconds: configuration.SchedulingBufferTime ?? null,
    maxCapacityBuffer:
      configuration.MaxCapacityBreachBehavior === 'IncreaseMaxCapacity'
        ? (configuration.MaxCapacityBuffer ?? 0)
        : null,
  };
}

function toMaxCapacity(
  buffer: number | null | undefined,
): Pick<PredictiveScalingConfiguration, 'MaxCapacityBreachBehavior' | 'MaxCapacityBuffer'> {
  return buffer === null || buffer === undefined
    ? { MaxCapacityBreachBehavior: 'HonorMaxCapacity', MaxCapacityBuffer: undefined }
    : { MaxCapacityBreachBehavior: 'IncreaseMaxCapacity', MaxCapacityBuffer: buffer };
}

function toMode(scalesFromForecast: boolean): PredictiveScalingMode {
  return scalesFromForecast ? 'ForecastAndScale' : 'ForecastOnly';
}

/** The current configuration with the changes; a policy has one metric specification. */
export function applyPredictiveChanges(
  current: PredictiveScalingConfiguration | undefined,
  changes: PredictivePolicyChanges,
  resourceLabel: string | undefined,
): PredictiveScalingConfiguration {
  const [specification] = current?.MetricSpecifications ?? [];
  const { schedulingBufferSeconds } = changes;
  return {
    MetricSpecifications: [
      {
        ...specification,
        TargetValue: changes.targetValue ?? specification?.TargetValue,
        ...(changes.metricType && {
          PredefinedMetricPairSpecification: {
            PredefinedMetricType: changes.metricType,
            ResourceLabel: resourceLabel,
          },
        }),
      },
    ],
    Mode:
      changes.scalesFromForecast === undefined ? current?.Mode : toMode(changes.scalesFromForecast),
    SchedulingBufferTime:
      schedulingBufferSeconds === undefined
        ? current?.SchedulingBufferTime
        : (schedulingBufferSeconds ?? undefined),
    ...(changes.maxCapacityBuffer === undefined
      ? {
          MaxCapacityBreachBehavior: current?.MaxCapacityBreachBehavior,
          MaxCapacityBuffer: current?.MaxCapacityBuffer,
        }
      : toMaxCapacity(changes.maxCapacityBuffer)),
  };
}

export function toPredictiveScalingConfiguration(
  input: PredictivePolicyInput,
  resourceLabel: string | undefined,
): PredictiveScalingConfiguration {
  return {
    MetricSpecifications: [
      {
        TargetValue: input.targetValue,
        PredefinedMetricPairSpecification: {
          PredefinedMetricType: input.metricType,
          ResourceLabel: resourceLabel,
        },
      },
    ],
    Mode: toMode(input.scalesFromForecast),
    SchedulingBufferTime: input.schedulingBufferSeconds,
    ...toMaxCapacity(input.maxCapacityBuffer),
  };
}

function toForecastPoints(
  timestamps: readonly Date[] = [],
  values: readonly number[] = [],
): ForecastPoint[] {
  return timestamps.flatMap((timestamp, index) => {
    const value = values[index];
    // The emulator answers NaN for an hour that it cannot forecast
    return value === undefined || !Number.isFinite(value)
      ? []
      : [{ timestamp: timestamp.toISOString(), value }];
  });
}

/** The load and the capacity that the policy expects in the next two days, hour by hour. */
export async function getPolicyForecast(
  client: AutoScalingClient,
  groupName: string,
  policyName: string,
): Promise<PolicyForecast> {
  const startTime = new Date();
  const endTime = new Date(startTime.getTime() + FORECAST_HOURS * HOUR_MS);
  const { LoadForecast, CapacityForecast } = await client.send(
    new GetPredictiveScalingForecastCommand({
      AutoScalingGroupName: groupName,
      PolicyName: policyName,
      StartTime: startTime,
      EndTime: endTime,
    }),
  );
  const load = LoadForecast?.[0];
  return {
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString(),
    load: toForecastPoints(load?.Timestamps, load?.Values),
    capacity: toForecastPoints(CapacityForecast?.Timestamps, CapacityForecast?.Values),
  };
}
