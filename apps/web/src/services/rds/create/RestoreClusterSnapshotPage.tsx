import { useNavigate, useParams } from 'react-router-dom';

import { formatDateTime } from '../../../utils/format';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useClusterSnapshotSource, useRestoreClusterFromSnapshot } from './create-queries';
import type { ClusterSnapshotSource } from './create-types';
import { LoadedResource } from './LoadedResource';
import { NewClusterForm, type NewClusterSubmission } from './NewClusterForm';
import { formFromClusterSnapshot, toRestoreClusterSettings } from './restore-requests';

function RestoreForm({ snapshot }: { snapshot: ClusterSnapshotSource }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const restore = useRestoreClusterFromSnapshot();

  function submit({ form, version }: NewClusterSubmission) {
    restore.mutate(
      {
        snapshotId: snapshot.id,
        request: { ...toRestoreClusterSettings(form, version), id: form.identifier.trim() },
      },
      {
        onSuccess: ({ cluster }) => {
          notify({
            type: 'success',
            content: `Successfully started restore of DB cluster ${cluster.id}.`,
          });
          navigate(rdsPaths.cluster(cluster.id));
        },
        onError: (error) => reportError(error, `Failed to restore snapshot ${snapshot.id}`),
      },
    );
  }

  return (
    <NewClusterForm
      title="Restore snapshot"
      submitLabel="Restore DB cluster"
      initial={formFromClusterSnapshot(snapshot)}
      source={[
        { label: 'Snapshot ID', value: snapshot.id },
        { label: 'DB engine', value: formatEngine(snapshot.engine) },
        { label: 'DB engine version', value: snapshot.engineVersion },
        { label: 'Snapshot creation time', value: formatDateTime(snapshot.createTime) },
      ]}
      cancelHref={rdsPaths.snapshot('cluster', snapshot.id)}
      isSubmitting={restore.isPending}
      onSubmit={submit}
    />
  );
}

export function RestoreClusterSnapshotPage() {
  const id = useParams().id ?? '';
  const snapshot = useClusterSnapshotSource(id);
  return (
    <LoadedResource
      query={snapshot}
      noun="DB cluster snapshot"
      id={id}
      backHref={rdsPaths.snapshots}
      backText="Go to Snapshots"
    >
      {(data) => <RestoreForm snapshot={data} />}
    </LoadedResource>
  );
}
