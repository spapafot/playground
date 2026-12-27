import { useNavigate, useParams } from 'react-router-dom';

import { formatDateTime } from '../../../utils/format';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useInstanceSnapshotSource, useRestoreInstanceFromSnapshot } from './create-queries';
import type { InstanceSnapshotSource } from './create-types';
import { FittingGroups } from './FittingGroups';
import { LoadedResource } from './LoadedResource';
import { NewInstanceForm, type NewInstanceSubmission } from './NewInstanceForm';
import { formFromInstanceSnapshot, toRestoreInstanceRequest } from './restore-requests';

function RestoreForm({ snapshot }: { snapshot: InstanceSnapshotSource }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const restore = useRestoreInstanceFromSnapshot();

  function submit({ form, version, limits }: NewInstanceSubmission) {
    restore.mutate(
      {
        snapshotId: snapshot.id,
        request: toRestoreInstanceRequest(form, version, limits, undefined),
      },
      {
        onSuccess: (instance) => {
          notify({
            type: 'success',
            content: `Successfully started restore of DB instance ${instance.id}.`,
          });
          navigate(rdsPaths.instance(instance.id));
        },
        onError: (error) => reportError(error, `Failed to restore snapshot ${snapshot.id}`),
      },
    );
  }

  return (
    <FittingGroups initial={formFromInstanceSnapshot(snapshot)}>
      {(initial) => (
        <NewInstanceForm
          variant="snapshot"
          title="Restore snapshot"
          submitLabel="Restore DB instance"
          initial={initial}
          source={[
            { label: 'Snapshot ID', value: snapshot.id },
            { label: 'DB engine', value: formatEngine(snapshot.engine) },
            { label: 'DB engine version', value: snapshot.engineVersion },
            { label: 'Snapshot creation time', value: formatDateTime(snapshot.createTime) },
          ]}
          cancelHref={rdsPaths.snapshot('instance', snapshot.id)}
          isSubmitting={restore.isPending}
          onSubmit={submit}
        />
      )}
    </FittingGroups>
  );
}

export function RestoreInstanceSnapshotPage() {
  const id = useParams().id ?? '';
  const snapshot = useInstanceSnapshotSource(id);
  return (
    <LoadedResource
      query={snapshot}
      noun="DB snapshot"
      id={id}
      backHref={rdsPaths.snapshots}
      backText="Go to Snapshots"
    >
      {(data) => <RestoreForm snapshot={data} />}
    </LoadedResource>
  );
}
