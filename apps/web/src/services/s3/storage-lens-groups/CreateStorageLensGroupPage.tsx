import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import { useTagDrafts } from '../shared/use-tag-drafts';
import { EMPTY_GROUP_FILTER_FORM, groupNameError } from './group-filter-form';
import { GroupForm } from './GroupForm';
import { storageLensGroupPaths } from './storage-lens-groups-paths';
import { useCreateStorageLensGroup } from './storage-lens-groups-queries';
import type { GroupFilter } from './storage-lens-groups-types';

export function CreateStorageLensGroupPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createGroup = useCreateStorageLensGroup();
  const [name, setName] = useState('');
  // GroupForm knows when the form was submitted, so it decides when the errors show
  const tagDrafts = useTagDrafts(true);
  const nameError = groupNameError(name);

  function create(filter: GroupFilter): void {
    if (nameError || tagDrafts.hasErrors) return;
    createGroup.mutate(
      { name, filter, ...tagDrafts.optionalTagMap() },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created Storage Lens group "${name}"` });
          navigate(storageLensGroupPaths.group(name));
        },
      },
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Create Storage Lens group</Header>}>
      <GroupForm
        initialValues={EMPTY_GROUP_FILTER_FORM}
        renderNameField={(isSubmitted) => (
          <FormField
            label="Storage Lens group name"
            constraintText="Up to 64 letters, digits, hyphens and underscores. You can't change the name after the group is created."
            errorText={isSubmitted ? nameError : undefined}
          >
            <Input value={name} onChange={({ detail }) => setName(detail.value)} />
          </FormField>
        )}
        renderFooter={(isSubmitted) => (
          <CreateTagsSection
            resourceLabel="Storage Lens groups"
            tags={tagDrafts.tags}
            keyErrors={isSubmitted ? tagDrafts.shownErrors : []}
            onChange={tagDrafts.setTags}
          />
        )}
        submitLabel="Create Storage Lens group"
        error={createGroup.error}
        isSubmitting={createGroup.isPending}
        onSubmit={create}
        onCancel={() => navigate(storageLensGroupPaths.list)}
      />
    </ContentLayout>
  );
}
