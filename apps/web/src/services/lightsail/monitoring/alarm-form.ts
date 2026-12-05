import { MAX_EVALUATION_PERIODS } from './monitoring-format';
import type {
  AlarmState,
  ComparisonOperator,
  ContactProtocol,
  TreatMissingData,
} from './monitoring-types';

const RESOURCE_NAME_PATTERN = /^\w[\w-]*\w$/;
const MAX_RESOURCE_NAME_LENGTH = 255;
const WHOLE_NUMBER_PATTERN = /^\d+$/;
export const ALARM_STATES: readonly AlarmState[] = ['ALARM', 'OK', 'INSUFFICIENT_DATA'];

export interface AlarmDraft {
  alarmName: string;
  comparisonOperator: ComparisonOperator;
  threshold: string;
  datapointsToAlarm: string;
  evaluationPeriods: string;
  treatMissingData: TreatMissingData;
  notificationEnabled: boolean;
  contactProtocols: ContactProtocol[];
  notificationTriggers: AlarmState[];
}

export type AlarmErrors = Partial<
  Record<'alarmName' | 'threshold' | 'periods' | 'triggers', string>
>;

/** The fields to fix before the alarm can be created (empty when it is valid). */
export function alarmDraftErrors(draft: AlarmDraft, existingNames: readonly string[]): AlarmErrors {
  const errors: AlarmErrors = {};
  const name = draft.alarmName.trim();
  if (!name || name.length > MAX_RESOURCE_NAME_LENGTH || !RESOURCE_NAME_PATTERN.test(name)) {
    errors.alarmName =
      'The alarm name must be 2 to 255 characters: letters, numbers, underscores and hyphens, starting and ending with a letter or number.';
  } else if (existingNames.includes(name)) {
    errors.alarmName = `An alarm named ${name} already exists.`;
  }
  if (draft.threshold.trim() === '' || !Number.isFinite(Number(draft.threshold))) {
    errors.threshold = 'Enter a number.';
  }
  const datapoints = Number(draft.datapointsToAlarm);
  const periods = Number(draft.evaluationPeriods);
  if (
    !WHOLE_NUMBER_PATTERN.test(draft.datapointsToAlarm.trim()) ||
    !WHOLE_NUMBER_PATTERN.test(draft.evaluationPeriods.trim()) ||
    periods < 1 ||
    periods > MAX_EVALUATION_PERIODS ||
    datapoints < 1 ||
    datapoints > periods
  ) {
    errors.periods = `Use whole numbers: 1 to ${MAX_EVALUATION_PERIODS} evaluation periods, and at most that many datapoints.`;
  }
  if (
    draft.notificationEnabled &&
    draft.contactProtocols.length > 0 &&
    draft.notificationTriggers.length === 0
  ) {
    errors.triggers = 'Choose at least one state to be notified of.';
  }
  return errors;
}

export function toggleItem<Item>(items: readonly Item[], item: Item, isChecked: boolean): Item[] {
  return isChecked
    ? [...items.filter((candidate) => candidate !== item), item]
    : items.filter((candidate) => candidate !== item);
}
