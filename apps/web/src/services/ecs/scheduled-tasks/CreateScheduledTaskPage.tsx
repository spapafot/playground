import { useNavigate, useParams } from 'react-router-dom';

import { focusInvalidField } from '../../../components/focus-invalid-field';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { RequireCluster } from '../clusters/RequireCluster';
import { ecsPaths } from '../ecs-paths';
import { useCreateScheduledTask } from './scheduled-tasks-queries';
import { ScheduledTaskForm } from './ScheduledTaskForm';

const HTTP_CONFLICT = 409;

/** Create scheduled task, built without a capture. */
export function CreateScheduledTaskPage() {
  const { cluster = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createScheduledTask = useCreateScheduledTask(cluster);
  const listPath = ecsPaths.cluster(cluster, 'scheduled-tasks');

  return (
    <RequireCluster clusterName={cluster}>
      <ScheduledTaskForm
        cluster={cluster}
        title="Create scheduled task"
        submitLabel="Create scheduled task"
        error={createScheduledTask.error}
        isSubmitting={createScheduledTask.isPending}
        onCancel={() => navigate(listPath)}
        onSubmit={(ruleName, input, form) =>
          createScheduledTask.mutate(
            { ruleName, ...input },
            {
              onSuccess: () => {
                notify({ type: 'success', content: `Scheduled task ${ruleName} was created.` });
                navigate(listPath);
              },
              onError: (error) => {
                // A taken name shows on its field
                if (error.status === HTTP_CONFLICT) focusInvalidField(form);
                else reportError(error, 'Failed to create scheduled task');
              },
            },
          )
        }
      />
    </RequireCluster>
  );
}
