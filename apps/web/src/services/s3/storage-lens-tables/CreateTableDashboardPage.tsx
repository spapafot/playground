import ContentLayout from '@cloudscape-design/components/content-layout';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { CreateTagsSection } from '../shared/CreateTagsSection';
import { useTagDrafts } from '../shared/use-tag-drafts';
import { DashboardForm, DashboardNameField } from '../storage-lens/DashboardForm';
import { dashboardNameError } from '../storage-lens/storage-lens-form';
import {
  EMPTY_TABLE_DASHBOARD_FORM,
  toTableDashboardSettings,
  validateTableDashboardForm,
} from './table-dashboard-form';
import { tableDashboardPaths } from './table-dashboards-paths';
import { useCreateTableDashboard } from './table-dashboards-queries';
import type { TableDashboardSettings } from './table-dashboards-types';
import { TableDashboardSections } from './TableDashboardSections';

export function CreateTableDashboardPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const createDashboard = useCreateTableDashboard();
  const [name, setName] = useState('');
  // DashboardForm knows when the form was submitted, so it decides when the errors show
  const tagDrafts = useTagDrafts(true);
  const nameError = dashboardNameError(name);

  function create(settings: TableDashboardSettings): void {
    if (nameError || tagDrafts.hasErrors) return;
    createDashboard.mutate(
      { name, settings, ...tagDrafts.optionalTagMap() },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully created dashboard "${name}"` });
          navigate(tableDashboardPaths.dashboard(name));
        },
      },
    );
  }

  return (
    <ContentLayout
      header={
        <Header
          variant="h1"
          description="An S3 Storage Lens for Tables dashboard analyzes the storage, activity and maintenance of your table buckets."
        >
          Create dashboard
        </Header>
      }
    >
      <DashboardForm
        initialValues={EMPTY_TABLE_DASHBOARD_FORM}
        validate={validateTableDashboardForm}
        toSettings={toTableDashboardSettings}
        renderNameField={(isSubmitted) => (
          <DashboardNameField
            value={name}
            errorText={isSubmitted ? nameError : undefined}
            onChange={setName}
          />
        )}
        renderSections={(props) => <TableDashboardSections {...props} />}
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
        onCancel={() => navigate(tableDashboardPaths.list)}
      />
    </ContentLayout>
  );
}
