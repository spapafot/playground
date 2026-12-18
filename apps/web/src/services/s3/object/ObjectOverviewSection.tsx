import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import Link from '@cloudscape-design/components/link';

import { CopyableValue } from '../../../components/CopyableValue';
import type { Bucket } from '../../../api/types';
import { DEFAULT_REGION, EMPTY_VALUE } from '../../../config';
import { formatDateTime, formatRegion } from '../../../utils/format';
import {
  buildObjectArn,
  buildObjectUrl,
  buildS3Uri,
  formatBytes,
  formatObjectType,
} from '../s3-format';
import type { ObjectDetail } from '../s3-types';

const OVERVIEW_COLUMNS = 2;

/** S3 returns the entity tag wrapped in double quotes; the console shows it without them. */
function stripQuotes(etag: string): string {
  return etag.replace(/^"|"$/g, '');
}

interface ObjectOverviewSectionProps {
  bucket: Bucket;
  object: ObjectDetail;
}

function ObjectUrl({ url }: { url: string | undefined }) {
  if (!url) return <>{EMPTY_VALUE}</>;
  return (
    <CopyableValue label="Object URL" value={url}>
      <Link href={url} external variant="primary">
        {url}
      </Link>
    </CopyableValue>
  );
}

function OptionalCopyableValue({ label, value }: { label: string; value: string | undefined }) {
  return value ? <CopyableValue label={label} value={value} /> : <>{EMPTY_VALUE}</>;
}

export function ObjectOverviewSection({ bucket, object }: ObjectOverviewSectionProps) {
  const bucketName = bucket.name;
  const region = bucket.region || DEFAULT_REGION;
  const entityTag = stripQuotes(object.etag ?? '');

  return (
    <Container header={<Header variant="h2">Object overview</Header>}>
      <KeyValuePairs
        columns={OVERVIEW_COLUMNS}
        items={[
          {
            type: 'group',
            items: [
              { label: 'Owner', value: object.owner ?? EMPTY_VALUE },
              { label: 'AWS Region', value: formatRegion(region) },
              { label: 'Last modified', value: formatDateTime(object.lastModified) },
              { label: 'Size', value: formatBytes(object.size) },
              { label: 'Type', value: formatObjectType(object.key) },
              { label: 'Key', value: <CopyableValue label="Key" value={object.key} /> },
            ],
          },
          {
            type: 'group',
            items: [
              {
                label: 'S3 URI',
                value: <CopyableValue label="S3 URI" value={buildS3Uri(bucketName, object.key)} />,
              },
              {
                label: 'Amazon Resource Name (ARN)',
                value: (
                  <OptionalCopyableValue label="ARN" value={buildObjectArn(bucket, object.key)} />
                ),
              },
              {
                label: 'Entity tag (Etag)',
                value: <CopyableValue label="Entity tag" value={entityTag} />,
              },
              {
                label: 'Object URL',
                value: <ObjectUrl url={buildObjectUrl(bucketName, object.key)} />,
              },
            ],
          },
        ]}
      />
    </Container>
  );
}
