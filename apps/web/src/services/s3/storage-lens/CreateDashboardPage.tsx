import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import { useTagDrafts } from '../shared/use-tag-drafts';
import { DashboardForm } from './DashboardForm';
import { dashboardNameError, EMPTY_DASHBOARD_FORM } from './storage-lens-form';
import { storageLensPaths } from './storage-lens-paths';
import { useCreateDashboard } from './storage-lens-queries';
import type { DashboardSettings } from './storage-lens-types';

export function CreateDashboardPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createDashboard = useCreateDashboard();
  const [name, setName] = useState('');
  // DashboardForm knows when the form was submitted, so it decides when the errors show
  const tagDrafts = useTagDrafts(true);
  const nameError = dashboardNameError(name);

  function create(settings: DashboardSettings): void {
    if (nameError || tagDrafts.hasErrors) return;
    createDashboard.mutate(
      { name, settings, ...tagDrafts.optionalTagMap() },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created dashboard "${name}"` });
          navigate(storageLensPaths.dashboard(name));
        },
      },
    );
  }

  return (
    <ContentLayout header={<Header variant="h1">Create dashboard</Header>}>
      <DashboardForm
        initialValues={EMPTY_DASHBOARD_FORM}
        renderNameField={(isSubmitted) => (
          <FormField
            label="Dashboard name"
            constraintText="Up to 64 letters, digits, hyphens, periods and underscores. You can't change the name after the dashboard is created."
            errorText={isSubmitted ? nameError : undefined}
          >
            <Input value={name} onChange={({ detail }) => setName(detail.value)} />
          </FormField>
        )}
        renderFooter={(isSubmitted) => (
          <CreateTagsSection
            resourceLabel="dashboards"
            tags={tagDrafts.tags}
            keyErrors={isSubmitted ? tagDrafts.shownErrors : []}
            onChange={tagDrafts.setTags}
          />
        )}
        submitLabel="Create dashboard"
        error={createDashboard.error}
        isSubmitting={createDashboard.isPending}
        onSubmit={create}
        onCancel={() => navigate(storageLensPaths.list)}
      />
    </ContentLayout>
  );
}
