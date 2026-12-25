import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useNotifications, useReportError } from '../../../shell/notifications';
import {
  BUS_QUERY_PARAMETER,
  DEFAULT_EVENT_BUS_NAME,
  eventbridgePaths,
} from '../eventbridge-paths';
import { buildCreateArchiveInput, createArchiveFormValues } from './archive-form-model';
import { ArchiveForm } from './ArchiveForm';
import { useCreateArchive } from './archives-queries';

export function CreateArchivePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createArchive = useCreateArchive();
  const [values, setValues] = useState(() =>
    createArchiveFormValues(searchParams.get(BUS_QUERY_PARAMETER) || DEFAULT_EVENT_BUS_NAME),
  );

  function create(): void {
    const input = buildCreateArchiveInput(values);
    createArchive.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `Archive ${input.name} was created successfully.` });
        navigate(eventbridgePaths.archive(input.name));
      },
      onError: (error) => reportError(error, 'Failed to create archive'),
    });
  }

  return (
    <ArchiveForm
      mode="create"
      values={values}
      onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      isSaving={createArchive.isPending}
      onSubmit={create}
      onCancel={() => navigate(eventbridgePaths.archives)}
    />
  );
}
