import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatEngine } from '../rds-format';
import { rdsPaths } from '../rds-paths';
import { useDbInstance } from '../rds-queries';
import type { DbInstance } from '../rds-types';
import { useCreateReadReplica } from './create-queries';
import { FittingGroups } from './FittingGroups';
import { LoadedResource } from './LoadedResource';
import { NewInstanceForm, type NewInstanceSubmission } from './NewInstanceForm';
import { formFromSourceInstance, toReadReplicaRequest } from './restore-requests';

function ReadReplicaForm({ source }: { source: DbInstance }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createReplica = useCreateReadReplica();

  function submit({ form, version, limits }: NewInstanceSubmission) {
    createReplica.mutate(
      { sourceId: source.id, request: toReadReplicaRequest(form, version, limits) },
      {
        onSuccess: (replica) => {
          notify({ type: 'success', content: `Creating read replica ${replica.id}.` });
          navigate(rdsPaths.instance(replica.id));
        },
        onError: (error) => reportError(error, `Failed to create a read replica of ${source.id}`),
      },
    );
  }

  return (
    <FittingGroups initial={formFromSourceInstance(source)}>
      {(initial) => (
        <NewInstanceForm
          variant="read-replica"
          title="Create read replica DB instance"
          submitLabel="Create read replica"
          initial={initial}
          source={[
            { label: 'Source DB instance', value: source.id },
            { label: 'DB engine', value: formatEngine(source.engine) },
            { label: 'DB engine version', value: source.engineVersion },
          ]}
          cancelHref={rdsPaths.instance(source.id)}
          isSubmitting={createReplica.isPending}
          onSubmit={submit}
        />
      )}
    </FittingGroups>
  );
}

export function CreateReadReplicaPage() {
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
      {(data) => <ReadReplicaForm source={data} />}
    </LoadedResource>
  );
}
