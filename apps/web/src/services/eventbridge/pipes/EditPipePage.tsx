import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useEditForm } from '../../../api/use-edit-form';
import { ChangedFieldsAlert } from '../../../components/ChangedFieldsAlert';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { buildPipeEdit, describePipe, pipeToFormValues, reapplyPipeEdits } from './pipe-form-model';
import type { PipeDetail } from './pipe-types';
import { pipeKeys, usePipe, useUpdatePipe } from './pipes-queries';
import { PipeWizard } from './PipeWizard';

function EditPipeForm({ pipe }: { pipe: PipeDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updatePipe = useUpdatePipe(pipe.name);
  const { state, opened, values, change, hasChanged, replaced, reloadAfter } = useEditForm(
    pipeKeys.detail(pipe.name),
    pipe,
    pipeToFormValues,
    { reapply: reapplyPipeEdits, describe: describePipe },
  );
  const openDetails = () => navigate(eventbridgePaths.pipe(pipe.name));

  return (
    <PipeWizard
      mode="edit"
      values={values}
      onChange={change}
      opened={opened}
      notice={hasChanged && <ChangedFieldsAlert setting="The pipe" replaced={replaced} />}
      onCancel={openDetails}
      onSave={async (input) => {
        const edit = buildPipeEdit(input, opened, state);
        if (isSameValue(edit.input, edit.loaded)) {
          openDetails();
          return;
        }
        try {
          await updatePipe.mutateAsync(edit);
        } catch (error) {
          reloadAfter(error as ApiError);
          throw error;
        }
        notify({ type: 'success', content: `Pipe ${pipe.name} was saved.` });
        openDetails();
      }}
    />
  );
}

export function EditPipePage() {
  const { name = '' } = useParams();
  const query = usePipe(name);

  const pipe = freshData(query);

  // The wizard brings its own headings
  if (pipe) return <EditPipeForm pipe={pipe} />;
  return (
    <ResourcePage
      resourceType="pipe"
      name={name}
      query={query}
      backHref={eventbridgePaths.pipes}
      backText="Pipes"
    >
      {() => <LoadingState text="Loading pipe" />}
    </ResourcePage>
  );
}
