import DatePicker from '@cloudscape-design/components/date-picker';
import FormField from '@cloudscape-design/components/form-field';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import TimeInput from '@cloudscape-design/components/time-input';

import { InfoLink } from '../../../../components/InfoLink';
import { DATE_LOCALE } from '../../../../utils/date-locale';
import { formatDateTime } from '../../../../utils/format';
import type { ResourceKind } from './field-props';

export interface RestoreTimeValue {
  mode: 'latest' | 'custom';
  /** YYYY-MM-DD, UTC. */
  date: string;
  /** hh:mm:ss, UTC. */
  time: string;
}

export interface RestoreWindow {
  earliest: Date;
  latest: Date;
}

const MS_PER_SECOND = 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const TIME_PATTERN = /^\d{2}:\d{2}:\d{2}$/;

/**
 * The window a custom time must fall in. The earliest time is rounded up to the next second:
 * the emulator compares in microseconds, so the millisecond time it lists is just too early.
 */
export function restoreWindowOf(
  earliest: string | null,
  latest: string | null,
): RestoreWindow | null {
  if (!earliest || !latest) return null;
  const earliestMs = Math.ceil(new Date(earliest).getTime() / MS_PER_SECOND) * MS_PER_SECOND;
  return { earliest: new Date(earliestMs), latest: new Date(latest) };
}

/** The latest restorable time as the form's starting custom value. */
export function initialRestoreTime(latest: string | null): RestoreTimeValue {
  const iso = latest ? new Date(latest).toISOString() : new Date().toISOString();
  return { mode: 'latest', date: iso.slice(0, 10), time: iso.slice(11, 19) };
}

export function toRestoreTime(value: RestoreTimeValue): string | undefined {
  return value.mode === 'latest' ? undefined : `${value.date}T${value.time}Z`;
}

export function validateRestoreTime(
  value: RestoreTimeValue,
  window: RestoreWindow | null,
): string | null {
  if (value.mode === 'latest') return null;
  if (!DATE_PATTERN.test(value.date) || !TIME_PATTERN.test(value.time)) {
    return 'Enter a date and a time (hh:mm:ss, UTC).';
  }
  const chosen = new Date(`${value.date}T${value.time}Z`);
  if (Number.isNaN(chosen.getTime())) return 'Enter a valid date and time.';
  if (window && (chosen < window.earliest || chosen > window.latest)) {
    return `Choose a time from ${formatDateTime(window.earliest.toISOString())} to ${formatDateTime(window.latest.toISOString())}.`;
  }
  return null;
}

interface RestoreTimeFieldProps {
  kind: ResourceKind;
  value: RestoreTimeValue;
  onChange: (value: RestoreTimeValue) => void;
  window: RestoreWindow | null;
  latestRestorableTime: string | null;
  errorText?: string;
}

function dayOf(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** The calendar day the date picker shows (it hands out local midnights). */
function calendarDay(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return [date.getFullYear(), month, day].join('-');
}

/** "Restore time": "Latest restorable time" or "Custom date and time" within the window. */
export function RestoreTimeField({
  kind,
  value,
  onChange,
  window,
  latestRestorableTime,
  errorText,
}: RestoreTimeFieldProps) {
  const windowText = window
    ? `${formatDateTime(window.earliest.toISOString())} - ${formatDateTime(window.latest.toISOString())}`
    : '-';
  return (
    <FormField
      label="Restore time"
      info={<InfoLink topic="Restore time" />}
      description={`Specify the date and time to restore your ${kind === 'instance' ? 'DB instance' : 'DB cluster'} from`}
      errorText={errorText}
    >
      <SpaceBetween size="s">
        <RadioGroup
          ariaLabel="Restore time"
          value={value.mode}
          items={[
            {
              value: 'latest',
              label: 'Latest restorable time',
              description: formatDateTime(latestRestorableTime),
            },
            {
              value: 'custom',
              label: 'Custom date and time',
              description: `Specify a date and time within the window: ${windowText}`,
            },
          ]}
          onChange={({ detail }) =>
            onChange({ ...value, mode: detail.value === 'custom' ? 'custom' : 'latest' })
          }
        />
        {value.mode === 'custom' && (
          <SpaceBetween direction="horizontal" size="l">
            <FormField label="Date" controlId="rds-restore-date" constraintText="YYYY/MM/DD">
              <DatePicker
                locale={DATE_LOCALE}
                controlId="rds-restore-date"
                value={value.date}
                placeholder="YYYY/MM/DD"
                openCalendarAriaLabel={(selected) =>
                  `Choose restore date${selected ? `, selected date is ${selected}` : ''}`
                }
                isDateEnabled={(date) =>
                  !window ||
                  (calendarDay(date) >= dayOf(window.earliest) &&
                    calendarDay(date) <= dayOf(window.latest))
                }
                onChange={({ detail }) => onChange({ ...value, date: detail.value })}
              />
            </FormField>
            <FormField label="Time" controlId="rds-restore-time" constraintText="hh:mm:ss (UTC)">
              <TimeInput
                controlId="rds-restore-time"
                format="hh:mm:ss"
                placeholder="hh:mm:ss"
                value={value.time}
                onChange={({ detail }) => onChange({ ...value, time: detail.value })}
              />
            </FormField>
          </SpaceBetween>
        )}
      </SpaceBetween>
    </FormField>
  );
}
