import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../../components/ResourceErrorAlert';
import { isNotFound } from '../../../../api/client';
import { freshData } from '../../../../api/fresh-data';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { changedFields } from '../../../../utils/changed-fields';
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
  const query = useSubnetGroup(name);
  const group = freshData(query);
  const modifySubnetGroup = useModifySubnetGroup();

  if (isNotFound(query.error)) return <SubnetGroupNotFound name={name} />;
  if (query.error && !group) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="subnet group"
        onRetry={() => void query.refetch()}
      />
    );
  }
  if (!group) return <LoadingState text="Loading subnet group" />;

  return (
    <SubnetGroupForm
      group={group}
      submitLabel="Save"
      isSubmitting={modifySubnetGroup.isPending}
      onCancel={() => navigate(rdsPaths.subnetGroup(name))}
      onSubmit={(input, { description, subnetIds }) => {
        const loaded = { name, description, subnetIds };
        if (Object.keys(changedFields(loaded, input)).length === 0) {
          navigate(rdsPaths.subnetGroup(name));
          return;
        }
        modifySubnetGroup.mutate(
          { ...input, loaded: { description, subnetIds } },
          {
            onSuccess: () => {
              notify({ type: 'success', content: `Successfully modified ${name}.` });
              navigate(rdsPaths.subnetGroup(name));
            },
            onError: (error) => reportError(error, 'Failed to modify DB subnet group'),
          },
        );
      }}
    />
  );
}
