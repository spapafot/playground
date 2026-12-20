import {
  Alert,
  Autocomplete,
  Button,
  Heading,
  SearchField,
  SelectField,
  Text,
  TextField,
} from '@aws-amplify/ui-react';
import { useState } from 'react';

import { AMPLIFY_DOCS } from '../hosting/amplify-docs';
import { AppPage, type AppPageContentProps } from '../hosting/AppPage';
import { downloadTextFile } from '../../../utils/download-text-file';
import { useCustomDomains } from '../hosting/hosting-queries';
import {
  AmplifyDialog,
  AmplifyTable,
  ErrorState,
  ExternalLink,
  HEADING_FONT_SIZE,
  Icon,
  PageHeading,
  type AmplifyTableColumn,
} from '../ui';
import {
  defaultAccessLogRange,
  HOURS,
  hourLabel,
  rangeError,
  rangeTime,
  type AccessLogRange,
} from './access-log-range';
import { useAccessLogs } from './monitoring-queries';
import type { AccessLogEntry } from './monitoring-types';

const DOMAIN_LABEL = 'Select a domain to view logs';
/** The Edit time range dialog is 600 px wide in capture 28. */
const TIME_RANGE_DIALOG_WIDTH = 600;

const COLUMNS: readonly AmplifyTableColumn<AccessLogEntry>[] = [
  { id: 'date', header: 'Date', cell: (entry) => entry.date, sortValue: (entry) => entry.date },
  {
    id: 'time',
    header: 'Time (UTC)',
    cell: (entry) => entry.time,
    sortValue: (entry) => entry.time,
  },
  {
    id: 'hostHeader',
    header: 'Hostheader',
    cell: (entry) => entry.hostHeader,
    sortValue: (entry) => entry.hostHeader,
  },
  {
    id: 'status',
    header: 'Status',
    cell: (entry) => entry.status,
    sortValue: (entry) => entry.status,
  },
  {
    id: 'userAgent',
    header: 'Useragent',
    cell: (entry) => entry.userAgent,
    sortValue: (entry) => entry.userAgent,
  },
];

function matches(entry: AccessLogEntry, search: string): boolean {
  const needle = search.trim().toLowerCase();
  if (needle === '') {
    return true;
  }
  return [entry.date, entry.time, entry.hostHeader, entry.status, entry.userAgent].some((value) =>
    value.toLowerCase().includes(needle),
  );
}

/** Access logs (captures 27 and 28): GenerateAccessLogs for one domain and a time range. */
export function AccessLogsPage() {
  return <AppPage crumbs={[{ text: 'Monitoring: Access logs' }]} content={AccessLogs} />;
}

function AccessLogs({ app }: AppPageContentProps) {
  const domains = useCustomDomains(app.appId);
  // The logs load for the chosen domain; typing alone does not start a request.
  const [domainName, setDomainName] = useState(app.defaultDomain ?? '');
  const [domainText, setDomainText] = useState(domainName);
  const [range, setRange] = useState<AccessLogRange>(() => defaultAccessLogRange());
  const [search, setSearch] = useState('');
  const [isEditingRange, setIsEditingRange] = useState(false);
  const domainOptions = [
    ...(app.defaultDomain ? [app.defaultDomain] : []),
    ...(domains.data ?? []).map((domain) => domain.domainName),
  ].map((name) => ({ id: name, label: name }));
  const input =
    domainName === ''
      ? null
      : {
          domainName,
          startTime: rangeTime(range.startDate, range.startHour).toISOString(),
          endTime: rangeTime(range.endDate, range.endHour).toISOString(),
        };
  const logs = useAccessLogs(app.appId, input);
  const entries = (logs.data?.entries ?? []).filter((entry) => matches(entry, search));

  return (
    <div className="pg-amh-stack">
      <PageHeading
        title="Access logs"
        description={
          <>
            Access logs in the Amplify console provide detailed records about requests that are made
            to your app. Log information can be useful in security and access audits.{' '}
            <ExternalLink href={AMPLIFY_DOCS.accessLogs}>Learn more</ExternalLink>
          </>
        }
      />
      <div className="pg-amh-sections">
        <div className="pg-amh-logs__source">
          <Text>Domain source</Text>
          <Autocomplete
            label={DOMAIN_LABEL}
            labelHidden
            options={domainOptions}
            value={domainText}
            onChange={(event) => setDomainText(event.target.value)}
            onBlur={() => setDomainName(domainText.trim())}
            onSelect={(option) => {
              setDomainText(option.label);
              setDomainName(option.label);
            }}
            onClear={() => {
              setDomainText('');
              setDomainName('');
            }}
          />
        </div>
        <div className="pg-amh-stack pg-amh-stack--medium">
          <div className="pg-amh-logs__header">
            <div className="pg-amh-logs__title">
              <Heading level={2} fontSize={HEADING_FONT_SIZE[2]} isTruncated>
                Access logs - {domainName || '-'}
              </Heading>
            </div>
            <div className="pg-amh-logs__toolbar">
              <SearchField
                label="search-domain-access-log"
                labelHidden
                placeholder="Search..."
                hasSearchButton={false}
                hasSearchIcon
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onClear={() => setSearch('')}
              />
              <Button
                aria-label="Refresh access logs"
                isDisabled={input === null}
                onClick={() => void logs.refetch()}
              >
                <Icon name="refresh-cw" size={14} />
              </Button>
              <Button onClick={() => setIsEditingRange(true)}>Edit time range</Button>
              <Button
                variation="primary"
                isDisabled={!logs.data}
                onClick={() => {
                  if (logs.data) {
                    downloadTextFile(`${domainName}-access-logs.csv`, logs.data.csv, 'text/csv');
                  }
                }}
              >
                Download
              </Button>
            </div>
          </div>
          {logs.isError ? (
            <ErrorState
              heading="Failed to load access logs"
              error={logs.error}
              onRetry={() => void logs.refetch()}
            />
          ) : (
            <AmplifyTable<AccessLogEntry>
              look="mrt"
              ariaLabel="Access logs"
              columns={COLUMNS}
              items={entries}
              getRowId={(entry) =>
                `${entry.date} ${entry.time} ${entry.hostHeader} ${entry.userAgent}`
              }
              loading={logs.isFetching && !logs.data}
              loadingText="Loading access logs"
              defaultSort={{ columnId: 'date', direction: 'descending' }}
            />
          )}
        </div>
      </div>
      {isEditingRange && (
        <TimeRangeDialog
          range={range}
          onClose={() => setIsEditingRange(false)}
          onConfirm={(next) => {
            setRange(next);
            setIsEditingRange(false);
          }}
        />
      )}
    </div>
  );
}

interface TimeRangeDialogProps {
  range: AccessLogRange;
  onClose: () => void;
  onConfirm: (range: AccessLogRange) => void;
}

function TimeRangeDialog({ range, onClose, onConfirm }: TimeRangeDialogProps) {
  const [draft, setDraft] = useState(range);
  const [error, setError] = useState<string | undefined>();

  function change(next: Partial<AccessLogRange>): void {
    setDraft((current) => ({ ...current, ...next }));
    setError(undefined);
  }

  function confirm(): void {
    const problem = rangeError(draft);
    if (problem) {
      setError(problem);
      return;
    }
    onConfirm(draft);
  }

  return (
    <AmplifyDialog
      open
      onClose={onClose}
      heading="Edit time range"
      maxWidth={TIME_RANGE_DIALOG_WIDTH}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button variation="primary" onClick={confirm}>
            Confirm
          </Button>
        </>
      }
    >
      <div className="pg-amh-stack pg-amh-stack--medium">
        <Text>
          You can access logs for any two week period starting with the date and time provided
          below, if you wish to access older logs, you will need to setup a Lambda function that
          runs every two weeks and stores the results in S3.{' '}
          <ExternalLink href={AMPLIFY_DOCS.accessLogsRange}>Learn more</ExternalLink>
        </Text>
        <Text fontWeight="bold">Date range</Text>
        <div className="pg-amh-range">
          <TextField
            label="Start date"
            type="date"
            value={draft.startDate}
            onChange={(event) => change({ startDate: event.target.value })}
          />
          <HourField
            label="Start hour (UTC)"
            value={draft.startHour}
            onChange={(startHour) => change({ startHour })}
          />
          <TextField
            label="End date"
            type="date"
            value={draft.endDate}
            onChange={(event) => change({ endDate: event.target.value })}
          />
          <HourField
            label="End hour (UTC)"
            value={draft.endHour}
            onChange={(endHour) => change({ endHour })}
          />
        </div>
        {error && <Alert variation="error">{error}</Alert>}
      </div>
    </AmplifyDialog>
  );
}

interface HourFieldProps {
  label: string;
  value: number;
  onChange: (hour: number) => void;
}

function HourField({ label, value, onChange }: HourFieldProps) {
  return (
    <SelectField
      label={label}
      value={String(value)}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {HOURS.map((hour) => (
        <option key={hour} value={hour}>
          {hourLabel(hour)}
        </option>
      ))}
    </SelectField>
  );
}
