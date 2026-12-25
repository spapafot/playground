import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import {
  archiveToFormValues,
  buildArchiveSettings,
  describeArchive,
  reapplyArchiveEdits,
} from './archive-form-model';
import type { ArchiveDetail } from './archive-types';
import { ArchiveForm } from './ArchiveForm';
import { archiveKeys, useArchive, useUpdateArchive } from './archives-queries';

function EditForm({ archive }: { archive: ArchiveDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateArchive = useUpdateArchive(archive.name);
  const { opened, values, change, hasChanged, replaced, reloadAfter } = useEditForm(
    archiveKeys.archive(archive.name),
    archive,
    archiveToFormValues,
    { reapply: reapplyArchiveEdits, describe: describeArchive },
  );
  const openDetails = () => navigate(eventbridgePaths.archive(archive.name));

  function save(): void {
    const settings = buildArchiveSettings(values);
    const loaded = buildArchiveSettings(opened);
    if (isSameValue(settings, loaded)) {
      openDetails();
      return;
    }
    const edit = { ...settings, loaded };
    updateArchive.mutate(edit, {
      onSuccess: () => {
        notify({ type: 'success', content: `Archive ${archive.name} was saved.` });
        openDetails();
      },
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to save archive');
      },
    });
  }

  return (
    <ArchiveForm
      mode="edit"
      values={values}
      onChange={change}
      opened={opened}
      isSaving={updateArchive.isPending}
      notice={hasChanged && <ChangedFieldsAlert setting="The archive" replaced={replaced} />}
      onSubmit={save}
      onCancel={openDetails}
    />
  );
}

export function EditArchivePage() {
  const { name = '' } = useParams();
  const query = useArchive(name);

  // The form brings its own heading
  const archive = freshData(query);
  if (archive) return <EditForm archive={archive} />;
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
