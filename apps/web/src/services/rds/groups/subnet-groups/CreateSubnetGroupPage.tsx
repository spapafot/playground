import { useNavigate } from 'react-router-dom';

import { RouterLink } from '../../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { rdsPaths } from '../../rds-paths';
import { useCreateSubnetGroup } from '../groups-queries';
import { SubnetGroupForm } from './SubnetGroupForm';

export function CreateSubnetGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createSubnetGroup = useCreateSubnetGroup();

  return (
    <SubnetGroupForm
      submitLabel="Create"
      isSubmitting={createSubnetGroup.isPending}
      onCancel={() => navigate(rdsPaths.subnetGroups)}
      onSubmit={(input) =>
        createSubnetGroup.mutate(input, {
          onSuccess: (group) => {
            notify({
              type: 'success',
              content: (
                <>
                  Successfully created {group.name}.{' '}
                  <RouterLink href={rdsPaths.subnetGroup(group.name)}>View subnet group</RouterLink>
                </>
              ),
            });
            navigate(rdsPaths.subnetGroups);
          },
          onError: (error) => reportError(error, 'Failed to create DB subnet group'),
        })
      }
    />
  );
}
