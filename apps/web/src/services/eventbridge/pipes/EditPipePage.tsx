import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { freshData } from '../../../api/fresh-data';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications } from '../../../shell/notifications';
import { isSameValue } from '../../../utils/changed-fields';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { buildPipeInput, pipeToFormValues } from './pipe-form-model';
import type { PipeDetail } from './pipe-types';
import { usePipe, useUpdatePipe } from './pipes-queries';
import { PipeWizard } from './PipeWizard';

function EditPipeForm({ pipe }: { pipe: PipeDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updatePipe = useUpdatePipe(pipe.name);
  // The query refreshes meanwhile, and a save sends the difference from what the form opened with
  const [{ roleArn }] = useState(pipe);
  const [initialValues] = useState(() => pipeToFormValues(pipe));
  const openDetails = () => navigate(eventbridgePaths.pipe(pipe.name));

  return (
    <PipeWizard
      mode="edit"
      initialValues={initialValues}
      onCancel={openDetails}
      onSave={async (_values, input) => {
        const loaded = buildPipeInput(initialValues, roleArn);
        if (isSameValue(input, loaded)) {
          openDetails();
          return;
        }
        await updatePipe.mutateAsync({ input, loaded });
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
