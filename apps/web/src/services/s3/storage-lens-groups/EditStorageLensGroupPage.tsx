import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { ChangedSettingAlert } from '../components/ChangedSettingAlert';
import { isSameContent } from '../shared/is-same-content';
import { ResourceFormGuard } from '../shared/ResourceFormGuard';
import { useLoadedValue } from '../shared/use-loaded-value';
import { toGroupFilter, toGroupFilterForm } from './group-filter-form';
import { GroupForm } from './GroupForm';
import { storageLensGroupPaths } from './storage-lens-groups-paths';
import { useStorageLensGroup, useUpdateStorageLensGroup } from './storage-lens-groups-queries';
import type { GroupFilter } from './storage-lens-groups-types';

function EditForm({ name, filter }: { name: string; filter: GroupFilter }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateGroup = useUpdateStorageLensGroup(name);
  const { loaded, hasChanged, noteRefusal } = useLoadedValue(filter);
  const [initialValues] = useState(() => toGroupFilterForm(filter));
  const openGroup = () => navigate(storageLensGroupPaths.group(name));

  function save(newFilter: GroupFilter): void {
    if (!hasChanged && isSameContent(newFilter, toGroupFilter(initialValues))) {
      openGroup();
      return;
    }
    updateGroup.mutate(
      { filter: newFilter, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully edited Storage Lens group "${name}"` });
          openGroup();
        },
        onError: noteRefusal,
      },
    );
  }

  return (
    <GroupForm
      initialValues={initialValues}
      renderNameField={() => <FormField label="Storage Lens group name">{name}</FormField>}
      notice={hasChanged && <ChangedSettingAlert setting="The Storage Lens group" />}
      submitLabel="Save changes"
      error={updateGroup.error}
      isSubmitting={updateGroup.isPending}
      onSubmit={save}
      onCancel={openGroup}
    />
  );
}

export function EditStorageLensGroupPage() {
  const { group: name = '' } = useParams();
  const query = useStorageLensGroup(name);

  return (
    <ContentLayout header={<Header variant="h1">Edit Storage Lens group</Header>}>
      <ResourceFormGuard
        resourceType="Storage Lens group"
        resourceName={name}
        query={query}
        listPath={storageLensGroupPaths.list}
        listText="View Storage Lens groups"
      >
        {({ filter }) => <EditForm name={name} filter={filter} />}
      </ResourceFormGuard>
    </ContentLayout>
  );
}
