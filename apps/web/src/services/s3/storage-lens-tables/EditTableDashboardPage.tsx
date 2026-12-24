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
import { DashboardForm } from '../storage-lens/DashboardForm';
import {
  toTableDashboardSettings,
  toTableFormValues,
  validateTableDashboardForm,
} from './table-dashboard-form';
import { tableDashboardPaths } from './table-dashboards-paths';
import { useTableDashboard, useUpdateTableDashboard } from './table-dashboards-queries';
import type { TableDashboardSettings } from './table-dashboards-types';
import { TableDashboardSections } from './TableDashboardSections';

function EditForm({ name, settings }: { name: string; settings: TableDashboardSettings }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateDashboard = useUpdateTableDashboard(name);
  const { loaded, hasChanged, noteRefusal } = useLoadedValue(settings);
  const [initialValues] = useState(() => toTableFormValues(settings));
  const openDashboard = () => navigate(tableDashboardPaths.dashboard(name));

  function save(newSettings: TableDashboardSettings): void {
    if (!hasChanged && isSameContent(newSettings, toTableDashboardSettings(initialValues))) {
      openDashboard();
      return;
    }
    updateDashboard.mutate(
      { settings: newSettings, loaded },
      {
        onSuccess: () => {
          notify({ type: 'success', content: `Successfully edited dashboard "${name}"` });
          openDashboard();
        },
        onError: noteRefusal,
      },
    );
  }

  return (
    <DashboardForm
      initialValues={initialValues}
      validate={validateTableDashboardForm}
      toSettings={toTableDashboardSettings}
      renderNameField={() => <FormField label="Dashboard name">{name}</FormField>}
      renderSections={(props) => <TableDashboardSections {...props} />}
      notice={hasChanged && <ChangedSettingAlert setting="The dashboard" />}
      submitLabel="Save changes"
      error={updateDashboard.error}
      isSubmitting={updateDashboard.isPending}
      onSubmit={save}
      onCancel={openDashboard}
    />
  );
}

export function EditTableDashboardPage() {
  const { dashboard: name = '' } = useParams();
  const query = useTableDashboard(name);

  return (
    <ContentLayout header={<Header variant="h1">Edit dashboard</Header>}>
      <ResourceFormGuard
        resourceType="dashboard"
        resourceName={name}
        query={query}
        listPath={tableDashboardPaths.list}
        listText="View dashboards"
      >
        {({ settings }) => <EditForm name={name} settings={settings} />}
      </ResourceFormGuard>
    </ContentLayout>
  );
}
