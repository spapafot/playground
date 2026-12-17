import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';
import StatusIndicator from '@cloudscape-design/components/status-indicator';

import { EMPTY_VALUE } from '../../../config';
import type { BucketAccess } from '../s3-types';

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

/** Whether anyone outside the account can reach the bucket, read from its other settings. */
export function AccessOverviewSection({ access }: { access: BucketAccess | null }) {
  return (
    <Container header={<Header variant="h2">Permissions overview</Header>}>
      <KeyValuePairs items={[{ label: 'Access', value: <AccessValue access={access} /> }]} />
    </Container>
  );
}
