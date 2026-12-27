import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useDbCluster, useDbInstances } from '../rds-queries';
import type { DbCluster, DbInstance } from '../rds-types';
import { useRestoreClusterToPointInTime } from './create-queries';
import { restoreWindowOf } from './fields/RestoreTimeField';
import { FittingGroups } from './FittingGroups';
import { LoadedResource } from './LoadedResource';
import { NewClusterForm, type NewClusterSubmission } from './NewClusterForm';
import { formFromSourceCluster, toRestoreClusterSettings } from './restore-requests';

function RestoreForm({ source, writer }: { source: DbCluster; writer: DbInstance | undefined }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const restore = useRestoreClusterToPointInTime();

  function submit({ form, version, restoreTime }: NewClusterSubmission) {
    restore.mutate(
      {
        sourceId: source.id,
        request: {
          ...toRestoreClusterSettings(form, version),
          id: form.identifier.trim(),
          restoreTime,
        },
      },
      {
        onSuccess: ({ cluster }) => {
          notify({
            type: 'success',
            content: `Successfully started restore of DB cluster ${cluster.id}.`,
          });
          navigate(rdsPaths.cluster(cluster.id));
        },
        onError: (error) => reportError(error, `Failed to restore DB cluster ${source.id}`),
      },
    );
  }

  return (
    <FittingGroups initial={formFromSourceCluster(source, writer)}>
      {(initial) => (
        <NewClusterForm
          title="Restore to point in time"
          submitLabel="Restore to point in time"
          initial={initial}
          source={[
            { label: 'Source DB cluster', value: source.id },
            { label: 'DB engine', value: formatEngine(source.engine) },
            { label: 'DB engine version', value: source.engineVersion },
          ]}
          restore={{
            window: restoreWindowOf(source.earliestRestorableTime, source.latestRestorableTime),
            latestRestorableTime: source.latestRestorableTime,
          }}
          cancelHref={rdsPaths.cluster(source.id)}
          isSubmitting={restore.isPending}
          onSubmit={submit}
        />
      )}
    </FittingGroups>
  );
}

function SourceWithWriter({ cluster }: { cluster: DbCluster }) {
  const instances = useDbInstances();
  if (instances.isPending) return null;
  const writerId = cluster.members.find((member) => member.isWriter)?.instanceId;
  const writer = instances.data?.find((instance) => instance.id === writerId);
  return <RestoreForm source={cluster} writer={writer} />;
}

export function RestoreClusterPointInTimePage() {
  const id = useParams().id ?? '';
  const cluster = useDbCluster(id);
  return (
    <LoadedResource
      query={cluster}
      noun="DB cluster"
      id={id}
      backHref={rdsPaths.databases}
      backText="Go to Databases"
    >
      {(data) => <SourceWithWriter cluster={data} />}
    </LoadedResource>
  );
}
