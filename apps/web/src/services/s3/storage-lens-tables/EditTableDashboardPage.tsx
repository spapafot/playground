import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { ResourceGuard } from '../shared/ResourceGuard';
import { DashboardForm } from '../storage-lens/DashboardForm';
import {
  toTableDashboardSettings,
  toTableFormValues,
  validateTableDashboardForm,
} from './table-dashboard-form';
import { tableDashboardPaths } from './table-dashboards-paths';
import { useTableDashboard, useUpdateTableDashboard } from './table-dashboards-queries';
import { TableDashboardSections } from './TableDashboardSections';

export function EditTableDashboardPage() {
  const { dashboard: name = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const query = useTableDashboard(name);
  const updateDashboard = useUpdateTableDashboard(name);
  const openDashboard = () => navigate(tableDashboardPaths.dashboard(name));

  return (
    <ContentLayout header={<Header variant="h1">Edit dashboard</Header>}>
      <ResourceGuard
        resourceType="dashboard"
        resourceName={name}
        query={query}
        listPath={tableDashboardPaths.list}
        listText="View dashboards"
      >
        {({ settings }) => (
          <DashboardForm
            initialValues={toTableFormValues(settings)}
            validate={validateTableDashboardForm}
            toSettings={toTableDashboardSettings}
            renderNameField={() => <FormField label="Dashboard name">{name}</FormField>}
            renderSections={(props) => <TableDashboardSections {...props} />}
            submitLabel="Save changes"
            error={updateDashboard.error}
            isSubmitting={updateDashboard.isPending}
            onSubmit={(newSettings) =>
              updateDashboard.mutate(newSettings, {
                onSuccess: () => {
                  notify({ type: 'success', content: `Successfully edited dashboard "${name}"` });
                  openDashboard();
                },
              })
            }
            onCancel={openDashboard}
          />
        )}
      </ResourceGuard>
    </ContentLayout>
  );
}
