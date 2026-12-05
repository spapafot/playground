import KeyValuePairs from '@cloudscape-design/components/key-value-pairs';

import { CopyableValue } from '../../../components/CopyableValue';
import { RouterLink } from '../../../components/RouterLink';
import { Ec2StateIndicator } from '../components/Ec2StateIndicator';
import { formatDetailDate, formatGiB, formatValue, MISSING_VALUE } from '../ec2-format';
import { ec2Paths } from '../ec2-paths';
import { encryptionLabel } from '../volumes/volume-format';
import { fullSnapshotSize, snapshotProgress, storageTierLabel } from './snapshot-format';
import type { SnapshotSummary } from './snapshots-types';

const DETAIL_COLUMNS = 4;
// The AMI snapshots name a placeholder volume that does not exist
const PLACEHOLDER_VOLUME_ID = 'vol-ffffffff';

function VolumeLink({ snapshot }: { snapshot: SnapshotSummary }) {
  if (!snapshot.volumeId) return <>{MISSING_VALUE}</>;
  if (snapshot.volumeId === PLACEHOLDER_VOLUME_ID || snapshot.ownerAlias === 'amazon') {
    return <>{snapshot.volumeId}</>;
  }
  return <RouterLink href={ec2Paths.volume(snapshot.volumeId)}>{snapshot.volumeId}</RouterLink>;
}

/** The snapshot's key-values, shared by the split panel and the detail page. */
export function SnapshotDetails({ snapshot }: { snapshot: SnapshotSummary }) {
  return (
    <KeyValuePairs
      columns={DETAIL_COLUMNS}
      items={[
        {
          label: 'Snapshot ID',
          value: <CopyableValue label="Snapshot ID" value={snapshot.snapshotId} />,
        },
        { label: 'Owner', value: formatValue(snapshot.ownerAlias ?? snapshot.ownerId) },
        { label: 'Description', value: formatValue(snapshot.description) },
        { label: 'Volume', value: <VolumeLink snapshot={snapshot} /> },
        { label: 'Volume size', value: formatGiB(snapshot.volumeSizeGiB) },
        { label: 'Full snapshot size', value: fullSnapshotSize(snapshot) },
        { label: 'Snapshot status', value: <Ec2StateIndicator state={snapshot.state} /> },
        { label: 'Progress', value: snapshotProgress(snapshot) },
        { label: 'Started', value: formatDetailDate(snapshot.startTime) },
        { label: 'Completed', value: formatDetailDate(snapshot.completionTime) },
        { label: 'Storage tier', value: storageTierLabel(snapshot.storageTier) },
        { label: 'Encryption', value: encryptionLabel(snapshot.encrypted) },
        { label: 'KMS key ID', value: formatValue(snapshot.kmsKeyId) },
      ]}
    />
  );
}
