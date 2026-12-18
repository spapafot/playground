import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { formatEnabled } from '../../../utils/format';
import { EditSettingButton } from '../components/EditSettingButton';
import { SettingContainer } from '../components/SettingContainer';
import type { AccessLogging, Section } from '../s3-types';
import {
  formatLoggingDestination,
  formatLogKeyFormat,
  LOG_DATE_SOURCES,
} from './access-logging-draft';
import { ACCESS_LOGGING_DESCRIPTION } from './property-descriptions';

const TITLE = 'Server access logging';

function toItems(logging: AccessLogging | null) {
  const status = { label: TITLE, value: formatEnabled(logging !== null) };
  if (!logging) return [status];
  const items = [
    status,
    { label: 'Destination', value: formatLoggingDestination(logging) },
    { label: 'Log object key format', value: formatLogKeyFormat(logging.keyFormat) },
  ];
  if (logging.keyFormat === 'simple') return items;
  return [
    ...items,
    {
      label: 'Source of date used in log object key format',
      value: LOG_DATE_SOURCES[logging.keyFormat],
    },
  ];
}

interface AccessLoggingSectionProps {
  bucketName: string;
  section: Section<AccessLogging | null>;
}

export function AccessLoggingSection({ bucketName, section }: AccessLoggingSectionProps) {
  return (
    <SettingContainer
      title={TITLE}
      description={ACCESS_LOGGING_DESCRIPTION}
      section={section}
      actions={
        <EditSettingButton bucketName={bucketName} settingId="logging" settingName={TITLE} />
      }
    >
      {(logging) => <KeyValuePairs items={toItems(logging)} />}
    </SettingContainer>
  );
}
