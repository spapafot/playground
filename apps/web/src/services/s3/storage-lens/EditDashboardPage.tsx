import ContentLayout from '@cloudscape-design/components/content-layout';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { ResourceGuard } from '../shared/ResourceGuard';
import { DashboardForm } from './DashboardForm';
import { DashboardSettingsSections } from './DashboardSettingsFields';
import { toDashboardSettings, toFormValues, validateDashboardForm } from './storage-lens-form';
import { storageLensPaths } from './storage-lens-paths';
import { useDashboard, useUpdateDashboard } from './storage-lens-queries';

export function EditDashboardPage() {
  const { dashboard: name = '' } = useParams();
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const query = useDashboard(name);
  const updateDashboard = useUpdateDashboard(name);
  const openDashboard = () => navigate(storageLensPaths.dashboard(name));

  return (
    <ContentLayout header={<Header variant="h1">Edit dashboard</Header>}>
      <ResourceGuard
        resourceType="dashboard"
        resourceName={name}
        query={query}
        listPath={storageLensPaths.list}
        listText="View dashboards"
      >
        {({ settings }) => (
          <DashboardForm
            initialValues={toFormValues(settings)}
            validate={validateDashboardForm}
            toSettings={toDashboardSettings}
            renderNameField={() => <FormField label="Dashboard name">{name}</FormField>}
            renderSections={(props) => <DashboardSettingsSections {...props} />}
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
