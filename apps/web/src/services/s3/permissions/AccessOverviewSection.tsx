import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import { BucketAccessFinding } from '../access-analyzer/BucketAccessFinding';
import type { BucketAccess } from '../s3-types';

const OVERVIEW_COLUMNS = 2;
const ACCESS_TEXTS: Record<Exclude<BucketAccess, 'public'>, string> = {
  'objects-can-be-public': 'Objects can be public',
  'not-public': 'Bucket and objects not public',
};

function AccessValue({ access }: { access: BucketAccess | null }) {
  if (access === 'public') {
    return <StatusIndicator type="warning">Public</StatusIndicator>;
  }
  return <>{access === null ? EMPTY_VALUE : ACCESS_TEXTS[access]}</>;
}

interface AccessOverviewSectionProps {
  bucketName: string;
  access: BucketAccess | null;
}

/**
 * Whether anyone outside the account can reach the bucket: "Access" is read from its other
 * settings, "Access finding" comes from IAM Access Analyzer.
 */
export function AccessOverviewSection({ bucketName, access }: AccessOverviewSectionProps) {
  return (
    <Container header={<Header variant="h2">Permissions overview</Header>}>
      <KeyValuePairs
        columns={OVERVIEW_COLUMNS}
        items={[
          { label: 'Access', value: <AccessValue access={access} /> },
          { label: 'Access finding', value: <BucketAccessFinding bucketName={bucketName} /> },
        ]}
      />
    </Container>
  );
}
