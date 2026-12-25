import {
  type Anomaly as SdkAnomaly,
  type AnomalyDetector as SdkAnomalyDetector,
  CreateLogAnomalyDetectorCommand,
  DeleteLogAnomalyDetectorCommand,
  type EvaluationFrequency,
  GetLogAnomalyDetectorCommand,
  UpdateLogAnomalyDetectorCommand,
  paginateListAnomalies,
  paginateListLogAnomalyDetectors,
} from '@aws-sdk/client-cloudwatch-logs';
import { mergeEdit } from '../../shared/merge-edit.js';
import { alreadyExistsError, notFoundError } from '../cloudwatch-errors.js';
import {
  type LogSettingsClients,
  bareLogGroupArn,
  describeLogGroup,
  toIsoTime,
} from './log-settings-clients.js';

const PAUSED_STATUS = 'PAUSED';
const LOG_GROUP_ARN_MARKER = ':log-group:';
/** Bounds the anomalies Playground lists at once. */
export const MAX_LISTED_ANOMALIES = 1000;

export interface AnomalyDetector {
  arn: string;
  name: string;
  logGroupNames: string[];
  evaluationFrequency: string | null;
  filterPattern: string;
  /** TRAINING, ANALYZING, PAUSED, DELETED or FAILED. */
  status: string;
  /** Days an anomaly stays visible. */
  anomalyVisibilityTime: number | null;
  creationTime: string | null;
  lastModifiedTime: string | null;
}

export interface Anomaly {
  id: string;
  detectorArn: string;
  pattern: string;
  priority: string | null;
  description: string;
  active: boolean;
  state: string;
  firstSeen: string | null;
  lastSeen: string | null;
  logGroupNames: string[];
}

export interface CreateAnomalyDetectorInput {
  name: string;
  logGroupName: string;
  evaluationFrequency: EvaluationFrequency;
  filterPattern?: string;
  anomalyVisibilityTime?: number;
}

export interface UpdateAnomalyDetectorInput {
  enabled: boolean;
  evaluationFrequency?: EvaluationFrequency;
  filterPattern?: string;
  anomalyVisibilityTime?: number;
}

export function logGroupNameFromArn(arn: string): string {
  const start = arn.indexOf(LOG_GROUP_ARN_MARKER);
  if (start < 0) return arn;
  const name = arn.slice(start + LOG_GROUP_ARN_MARKER.length);
  return name.endsWith(':*') ? name.slice(0, -2) : name;
}

export function toAnomalyDetector(detector: SdkAnomalyDetector): AnomalyDetector {
  return {
    arn: detector.anomalyDetectorArn ?? '',
    name: detector.detectorName ?? '',
    logGroupNames: (detector.logGroupArnList ?? []).map(logGroupNameFromArn),
    evaluationFrequency: detector.evaluationFrequency ?? null,
    filterPattern: detector.filterPattern ?? '',
    status: detector.anomalyDetectorStatus ?? 'TRAINING',
    anomalyVisibilityTime: detector.anomalyVisibilityTime ?? null,
    creationTime: toIsoTime(detector.creationTimeStamp),
    lastModifiedTime: toIsoTime(detector.lastModifiedTimeStamp),
  };
}

export function toAnomaly(anomaly: SdkAnomaly): Anomaly {
  return {
    id: anomaly.anomalyId ?? '',
    detectorArn: anomaly.anomalyDetectorArn ?? '',
    pattern: anomaly.patternString ?? '',
    priority: anomaly.priority ?? null,
    description: anomaly.description ?? '',
    active: anomaly.active ?? false,
    state: anomaly.state ?? 'Active',
    firstSeen: toIsoTime(anomaly.firstSeen),
    lastSeen: toIsoTime(anomaly.lastSeen),
    logGroupNames: (anomaly.logGroupArnList ?? []).map(logGroupNameFromArn),
  };
}

export function createAnomalyDetectorsService(clients: LogSettingsClients) {
  /** Every detector, or the ones that watch one log group. */
  async function listDetectors(logGroupName?: string): Promise<AnomalyDetector[]> {
    const filterLogGroupArn = logGroupName
      ? bareLogGroupArn(await describeLogGroup(clients.logs(), logGroupName))
      : undefined;
    const detectors: AnomalyDetector[] = [];
    const pages = paginateListLogAnomalyDetectors(
      { client: clients.logs(), stopOnSameToken: true },
      { filterLogGroupArn },
    );
    for await (const page of pages) {
      detectors.push(...(page.anomalyDetectors ?? []).map(toAnomalyDetector));
    }
    return detectors;
  }

  /** Detector names need not be unique in the API; the console keeps them apart per account. */
  async function createDetector(input: CreateAnomalyDetectorInput): Promise<AnomalyDetector> {
    const group = await describeLogGroup(clients.logs(), input.logGroupName);
    if ((await listDetectors()).some((detector) => detector.name === input.name)) {
      throw alreadyExistsError(`An anomaly detector named ${input.name} already exists.`);
    }
    const response = await clients.logs().send(
      new CreateLogAnomalyDetectorCommand({
        detectorName: input.name,
        logGroupArnList: [bareLogGroupArn(group)],
        evaluationFrequency: input.evaluationFrequency,
        filterPattern: input.filterPattern || undefined,
        anomalyVisibilityTime: input.anomalyVisibilityTime,
      }),
    );
    const created = (await listDetectors()).find(
      (detector) => detector.arn === response.anomalyDetectorArn,
    );
    if (!created) throw new Error(`The anomaly detector ${input.name} was not saved.`);
    return created;
  }

  /**
   * Saves what differs from `loaded`, the settings that the form was opened with. AWS doesn't say
   * whether the update keeps a setting that is left out, so it gets all of them, read just now.
   */
  async function updateDetector(
    arn: string,
    edited: UpdateAnomalyDetectorInput,
    loaded?: UpdateAnomalyDetectorInput,
  ): Promise<void> {
    const current = await clients
      .logs()
      .send(new GetLogAnomalyDetectorCommand({ anomalyDetectorArn: arn }))
      .catch((error: unknown) => {
        const isMissing = error instanceof Error && error.name === 'ResourceNotFoundException';
        throw isMissing ? notFoundError('The anomaly detector does not exist.') : error;
      });
    const settings = mergeEdit<UpdateAnomalyDetectorInput>(
      `The anomaly detector ${current.detectorName}`,
      {
        current: {
          enabled: current.anomalyDetectorStatus !== PAUSED_STATUS,
          evaluationFrequency: current.evaluationFrequency,
          filterPattern: current.filterPattern,
          anomalyVisibilityTime: current.anomalyVisibilityTime,
        },
        edited,
        loaded,
      },
    );
    await clients
      .logs()
      .send(new UpdateLogAnomalyDetectorCommand({ ...settings, anomalyDetectorArn: arn }));
  }

  async function deleteDetector(arn: string): Promise<void> {
    await clients.logs().send(new DeleteLogAnomalyDetectorCommand({ anomalyDetectorArn: arn }));
  }

  /** The anomalies of one detector, or of all of them. */
  async function listAnomalies(detectorArn?: string): Promise<Anomaly[]> {
    const anomalies: Anomaly[] = [];
    const pages = paginateListAnomalies(
      { client: clients.logs(), stopOnSameToken: true },
      { anomalyDetectorArn: detectorArn },
    );
    for await (const page of pages) {
      anomalies.push(...(page.anomalies ?? []).map(toAnomaly));
      if (anomalies.length >= MAX_LISTED_ANOMALIES) break;
    }
    return anomalies.slice(0, MAX_LISTED_ANOMALIES);
  }

  return { listDetectors, createDetector, updateDetector, deleteDetector, listAnomalies };
}

export type AnomalyDetectorsService = ReturnType<typeof createAnomalyDetectorsService>;
