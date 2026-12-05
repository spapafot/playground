import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import type { Bucket } from '../../../api/types';
import { CopyableValue } from '../../../components/CopyableValue';
import { formatDateTime, formatRegion } from '../../../utils/format';

const OVERVIEW_COLUMNS = 3;
const ARN_LABEL = 'Amazon Resource Name (ARN)';

export function BucketOverviewSection({ bucket }: { bucket: Bucket }) {
  return (
    <Container header={<Header variant="h2">Bucket overview</Header>}>
      <KeyValuePairs
        columns={OVERVIEW_COLUMNS}
        items={[
          { label: 'AWS Region', value: formatRegion(bucket.region) },
          { label: ARN_LABEL, value: <CopyableValue label="ARN" value={bucket.arn} /> },
          { label: 'Creation date', value: formatDateTime(bucket.creationDate) },
        ]}
      />
    </Container>
  );
}
