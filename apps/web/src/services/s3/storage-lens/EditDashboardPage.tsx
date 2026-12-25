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
import { DashboardForm } from './DashboardForm';
import { DashboardSettingsSections } from './DashboardSettingsFields';
import { toDashboardSettings, toFormValues, validateDashboardForm } from './storage-lens-form';
import { storageLensPaths } from './storage-lens-paths';
import { useDashboard, useUpdateDashboard } from './storage-lens-queries';
import type { DashboardSettings } from './storage-lens-types';

function EditForm({ name, settings }: { name: string; settings: DashboardSettings }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateDashboard = useUpdateDashboard(name);
  const { loaded, hasChanged, noteRefusal } = useLoadedValue(settings);
  const [initialValues] = useState(() => toFormValues(settings));
  const openDashboard = () => navigate(storageLensPaths.dashboard(name));

  function save(newSettings: DashboardSettings): void {
    if (!hasChanged && isSameContent(newSettings, toDashboardSettings(initialValues))) {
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
      validate={validateDashboardForm}
      toSettings={toDashboardSettings}
      renderNameField={() => <FormField label="Dashboard name">{name}</FormField>}
      renderSections={(props) => <DashboardSettingsSections {...props} />}
      notice={hasChanged && <ChangedSettingAlert setting="The dashboard" />}
      submitLabel="Save changes"
      error={updateDashboard.error}
      isSubmitting={updateDashboard.isPending}
      onSubmit={save}
      onCancel={openDashboard}
    />
  );
}

export function EditDashboardPage() {
  const { dashboard: name = '' } = useParams();
  const query = useDashboard(name);

  return (
    <ContentLayout header={<Header variant="h1">Edit dashboard</Header>}>
      <ResourceFormGuard
        resourceType="dashboard"
        resourceName={name}
        query={query}
        listPath={storageLensPaths.list}
        listText="View dashboards"
      >
        {({ settings }) => <EditForm name={name} settings={settings} />}
      </ResourceFormGuard>
    </ContentLayout>
  );
}
