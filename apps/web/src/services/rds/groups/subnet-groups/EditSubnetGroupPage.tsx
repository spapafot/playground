import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { isNotFound } from '../../../../api/client';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { rdsPaths } from '../../rds-paths';
import { useModifySubnetGroup, useSubnetGroup } from '../groups-queries';
import { SubnetGroupForm } from './SubnetGroupForm';
import { SubnetGroupNotFound } from './SubnetGroupNotFound';

/** Built without a capture: the create form with the name and VPC fixed. */
export function EditSubnetGroupPage() {
  const name = useParams().name ?? '';
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const group = useSubnetGroup(name);
  const modifySubnetGroup = useModifySubnetGroup();

  if (group.isPending) return <LoadingState text="Loading subnet group" />;
  if (isNotFound(group.error)) return <SubnetGroupNotFound name={name} />;
  if (group.error) {
    return (
      <ResourceErrorAlert
        error={group.error}
        resourceLabel="subnet group"
        onRetry={() => void group.refetch()}
      />
    );
  }

  return (
    <SubnetGroupForm
      group={group.data}
      submitLabel="Save"
      isSubmitting={modifySubnetGroup.isPending}
      onCancel={() => navigate(rdsPaths.subnetGroup(name))}
      onSubmit={(input) =>
        modifySubnetGroup.mutate(input, {
          onSuccess: () => {
            notify({ type: 'success', content: `Successfully modified ${name}.` });
            navigate(rdsPaths.subnetGroup(name));
          },
          onError: (error) => reportError(error, 'Failed to modify DB subnet group'),
        })
      }
    />
  );
}
