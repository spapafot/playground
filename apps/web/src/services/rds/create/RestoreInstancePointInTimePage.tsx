import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useDbInstance } from '../rds-queries';
import type { DbInstance } from '../rds-types';
import { useRestoreInstanceToPointInTime } from './create-queries';
import { restoreWindowOf } from './fields/RestoreTimeField';
import { FittingGroups } from './FittingGroups';
import { LoadedResource } from './LoadedResource';
import { NewInstanceForm, type NewInstanceSubmission } from './NewInstanceForm';
import { formFromSourceInstance, toRestoreInstanceRequest } from './restore-requests';

function RestoreForm({ source }: { source: DbInstance }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const restore = useRestoreInstanceToPointInTime();

  function submit({ form, version, limits, restoreTime }: NewInstanceSubmission) {
    restore.mutate(
      {
        sourceId: source.id,
        request: toRestoreInstanceRequest(form, version, limits, restoreTime),
      },
      {
        onSuccess: (instance) => {
          notify({
            type: 'success',
            content: `Successfully started restore of DB instance ${instance.id}.`,
          });
          navigate(rdsPaths.instance(instance.id));
        },
        onError: (error) => reportError(error, `Failed to restore DB instance ${source.id}`),
      },
    );
  }

  return (
    <FittingGroups initial={formFromSourceInstance(source)}>
      {(initial) => (
        <NewInstanceForm
          variant="point-in-time"
          title="Restore to point in time"
          submitLabel="Restore to point in time"
          initial={initial}
          source={[
            { label: 'Source DB instance', value: source.id },
            { label: 'DB engine', value: formatEngine(source.engine) },
            { label: 'DB engine version', value: source.engineVersion },
          ]}
          // The emulator refuses times before the instance was created, whatever the backup reports
          restore={{
            window: restoreWindowOf(source.createTime, source.latestRestorableTime),
            latestRestorableTime: source.latestRestorableTime,
          }}
          cancelHref={rdsPaths.instance(source.id)}
          isSubmitting={restore.isPending}
          onSubmit={submit}
        />
      )}
    </FittingGroups>
  );
}

export function RestoreInstancePointInTimePage() {
  const id = useParams().id ?? '';
  const instance = useDbInstance(id);
  return (
    <LoadedResource
      query={instance}
      noun="DB instance"
      id={id}
      backHref={rdsPaths.databases}
      backText="Go to Databases"
    >
      {(data) => <RestoreForm source={data} />}
    </LoadedResource>
  );
}
