import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { ResourceGuard } from '../shared/ResourceGuard';
import { toGroupFilterForm } from './group-filter-form';
import { GroupForm } from './GroupForm';
import { storageLensGroupPaths } from './storage-lens-groups-paths';
import { useStorageLensGroup, useUpdateStorageLensGroup } from './storage-lens-groups-queries';
import type { GroupFilter } from './storage-lens-groups-types';

export function EditStorageLensGroupPage() {
  const { group: name = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const query = useStorageLensGroup(name);
  const updateGroup = useUpdateStorageLensGroup(name);

  function save(filter: GroupFilter): void {
    updateGroup.mutate(filter, {
      onSuccess: () => {
        notify({ type: 'success', content: `Successfully edited Storage Lens group "${name}"` });
        navigate(storageLensGroupPaths.group(name));
      },
    });
  }

  return (
    <ContentLayout header={<Header variant="h1">Edit Storage Lens group</Header>}>
      <ResourceGuard
        resourceType="Storage Lens group"
        resourceName={name}
        query={query}
        listPath={storageLensGroupPaths.list}
        listText="View Storage Lens groups"
      >
        {(group) => (
          <GroupForm
            initialValues={toGroupFilterForm(group.filter)}
            renderNameField={() => <FormField label="Storage Lens group name">{name}</FormField>}
            submitLabel="Save changes"
            error={updateGroup.error}
            isSubmitting={updateGroup.isPending}
            onSubmit={save}
            onCancel={() => navigate(storageLensGroupPaths.group(name))}
          />
        )}
      </ResourceGuard>
    </ContentLayout>
  );
}
