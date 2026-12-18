import type { KeyValuePairsProps } from '@cloudscape-design/components/key-value-pairs';
import SpaceBetween from '@cloudscape-design/components/space-between';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { DEFAULT_REGION, EMPTY_VALUE } from '../../../config';
import { formatRegion } from '../../../utils/format';
import { s3Paths } from '../s3-paths';
import {
  EXPORT_ENCRYPTION_LABELS,
  REPORT_BUCKET_TYPE_LABELS,
  type ScopeWording,
} from './storage-lens-form';
import type { MetricsExport, ScopeMode, TableExport } from './storage-lens-types';

export const DETAIL_COLUMNS = 3;

interface NameLinksProps {
  names: readonly string[];
  hrefOf: (name: string) => string;
}

/** The buckets or groups a dashboard names, one link each. */
export function NameLinks({ names, hrefOf }: NameLinksProps) {
  return (
    <SpaceBetween size="xxs">
      {names.map((name) => (
        <RouterLink key={name} href={hrefOf(name)}>
          {name}
        </RouterLink>
      ))}
    </SpaceBetween>
  );
}

/** "General" of a dashboard page. */
export function generalItems(isEnabled: boolean, arn: string): KeyValuePairsProps.Pair[] {
  return [
    { label: 'Home Region', value: formatRegion(DEFAULT_REGION) },
    { label: 'Status', value: isEnabled ? 'Enabled' : 'Disabled' },
    {
      label: 'Amazon Resource Name (ARN)',
      value: <CopyableValue label="Dashboard ARN" value={arn} />,
    },
  ];
}

export function scopeItems(
  scope: { mode: ScopeMode; bucketNames: readonly string[] },
  wording: ScopeWording,
  hrefOf: (bucketName: string) => string,
): KeyValuePairsProps.Pair[] {
  const { mode, bucketNames } = scope;
  const modeItem = { label: wording.title, value: wording.modes[mode] };
  if (mode === 'all') return [modeItem];
  return [
    modeItem,
    {
      label: `${wording.title} to ${mode}`,
      value: <NameLinks names={bucketNames} hrefOf={hrefOf} />,
    },
  ];
}

function encryptionItems({ encryption, kmsKeyArn }: TableExport): KeyValuePairsProps.Pair[] {
  const items: KeyValuePairsProps.Pair[] = [
    {
      label: 'Encryption of the export',
      value: encryption === 'none' ? EMPTY_VALUE : EXPORT_ENCRYPTION_LABELS[encryption],
    },
  ];
  if (kmsKeyArn) {
    items.push({
      label: 'AWS KMS key ARN',
      value: <CopyableValue label="AWS KMS key ARN" value={kmsKeyArn} />,
    });
  }
  return items;
}

function bucketItems({ format, bucketName, prefix }: MetricsExport): KeyValuePairsProps.Pair[] {
  return [
    { label: 'Bucket type', value: REPORT_BUCKET_TYPE_LABELS.general },
    { label: 'Output format', value: format === 'Parquet' ? 'Apache Parquet' : format },
    {
      label: 'Destination bucket',
      value: <NameLinks names={[bucketName]} hrefOf={s3Paths.bucket} />,
    },
    { label: 'Destination prefix', value: prefix ?? EMPTY_VALUE },
  ];
}

/** One group per report, listing each destination the report has. */
export function reportGroup(
  title: string,
  bucket: MetricsExport | null,
  table: TableExport | null,
): KeyValuePairsProps.Group {
  const items: KeyValuePairsProps.Pair[] = [
    { label: 'Status', value: bucket || table ? 'Enabled' : 'Disabled' },
  ];
  if (bucket) items.push(...bucketItems(bucket), ...encryptionItems(bucket));
  if (table) {
    items.push(
      { label: 'Bucket type', value: REPORT_BUCKET_TYPE_LABELS.table },
      ...encryptionItems(table),
    );
  }
  return { type: 'group', title, items };
}

export function cloudWatchGroup(isPublished: boolean): KeyValuePairsProps.Group {
  return {
    type: 'group',
    title: 'Metrics publishing',
    items: [{ label: 'CloudWatch publishing', value: isPublished ? 'Enabled' : 'Disabled' }],
  };
}
