import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import {
  type ArchiveFormValues,
  archiveToFormValues,
  buildArchiveSettings,
} from './archive-form-model';
import type { ArchiveDetail } from './archive-types';
import { ArchiveForm } from './ArchiveForm';
import { useArchive, useUpdateArchive } from './archives-queries';

function EditForm({ archive }: { archive: ArchiveDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateArchive = useUpdateArchive(archive.name);
  // Read once: a refetch after saving must not reset what the user is editing
  const [initialValues] = useState(() => archiveToFormValues(archive));
  const openDetails = () => navigate(eventbridgePaths.archive(archive.name));

  function save(values: ArchiveFormValues): void {
    updateArchive.mutate(buildArchiveSettings(values), {
      onSuccess: () => {
        notify({ type: 'success', content: `Archive ${archive.name} was saved.` });
        openDetails();
      },
      onError: (error) => reportError(error, 'Failed to save archive'),
    });
  }

  return (
    <ArchiveForm
      mode="edit"
      initialValues={initialValues}
      isSaving={updateArchive.isPending}
      onSubmit={save}
      onCancel={openDetails}
    />
  );
}

export function EditArchivePage() {
  const { name = '' } = useParams();
  const query = useArchive(name);

  // The form brings its own heading
  if (query.data) return <EditForm archive={query.data} />;
  return (
    <ResourcePage
      resourceType="archive"
      name={name}
      query={query}
      backHref={eventbridgePaths.archives}
      backText="Archives"
    >
      {() => <LoadingState text="Loading archive" />}
    </ResourcePage>
  );
}
