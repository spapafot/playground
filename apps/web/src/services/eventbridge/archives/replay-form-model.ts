import {
  type DateTimeValue,
  fromIso,
  isDateTimeComplete,
  utcToIso,
} from '../../../components/date-time-value';
import type { StartReplayInput } from './archive-types';

const NAME_PATTERN = /^[A-Za-z0-9._-]{1,64}$/;
const MAX_DESCRIPTION_LENGTH = 512;
const HOUR_MS = 3_600_000;
export const REPLAY_NAME_CONSTRAINT =
  'Up to 64 letters, numbers, periods (.), hyphens (-) and underscores (_).';

export interface ReplayFormValues {
  name: string;
  description: string;
  archiveName: string;
  /** In UTC. */
  eventsFrom: DateTimeValue;
  eventsUntil: DateTimeValue;
  sendsToAllRules: boolean;
  ruleArns: string[];
}

export interface ReplayFormErrors {
  name?: string;
  description?: string;
  archiveName?: string;
  eventsFrom?: string;
  eventsUntil?: string;
  ruleArns?: string;
}

/** The last hour, which holds the events a user has just sent. */
export function createReplayFormValues(archiveName: string, now: Date): ReplayFormValues {
  return {
    name: '',
    description: '',
    archiveName,
    eventsFrom: fromIso(new Date(now.getTime() - HOUR_MS).toISOString()),
    eventsUntil: fromIso(now.toISOString()),
    sendsToAllRules: true,
    ruleArns: [],
  };
}

function timeFrameErrors({ eventsFrom, eventsUntil }: ReplayFormValues): ReplayFormErrors {
  const missing = 'Enter a date and a time.';
  if (!isDateTimeComplete(eventsFrom)) return { eventsFrom: missing };
  if (!isDateTimeComplete(eventsUntil)) return { eventsUntil: missing };
  return utcToIso(eventsFrom) < utcToIso(eventsUntil)
    ? {}
    : { eventsUntil: 'The end time must come after the start time.' };
}

export function validateReplayForm(values: ReplayFormValues): ReplayFormErrors {
  return {
    name: NAME_PATTERN.test(values.name.trim())
      ? undefined
      : `Enter a name. ${REPLAY_NAME_CONSTRAINT}`,
    description:
      values.description.length > MAX_DESCRIPTION_LENGTH
        ? `The description can have up to ${MAX_DESCRIPTION_LENGTH} characters.`
        : undefined,
    archiveName: values.archiveName ? undefined : 'Choose the archive to replay.',
    ...timeFrameErrors(values),
    ruleArns:
      !values.sendsToAllRules && values.ruleArns.length === 0
        ? 'Choose at least one rule.'
        : undefined,
  };
}

export function hasReplayFormErrors(errors: ReplayFormErrors): boolean {
  return Object.values(errors).some((error) => error !== undefined);
}

export function buildStartReplayInput(values: ReplayFormValues): StartReplayInput {
  const description = values.description.trim();
  return {
    name: values.name.trim(),
    archiveName: values.archiveName,
    ...(description ? { description } : {}),
    eventsFrom: utcToIso(values.eventsFrom),
    eventsUntil: utcToIso(values.eventsUntil),
    ...(values.sendsToAllRules ? {} : { ruleArns: values.ruleArns }),
  };
}
