import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { ResourcePage } from '../components/ResourcePage';
import { eventbridgePaths } from '../eventbridge-paths';
import { pipeToFormValues } from './pipe-form-model';
import type { PipeDetail } from './pipe-types';
import { usePipe, useUpdatePipe } from './pipes-queries';
import { PipeWizard } from './PipeWizard';

function EditPipeForm({ pipe }: { pipe: PipeDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updatePipe = useUpdatePipe(pipe.name);
  const [initialValues] = useState(() => pipeToFormValues(pipe));
  const openDetails = () => navigate(eventbridgePaths.pipe(pipe.name));

  return (
    <PipeWizard
      mode="edit"
      initialValues={initialValues}
      onCancel={openDetails}
      onSave={async (_values, input) => {
        await updatePipe.mutateAsync(input);
        notify({ type: 'success', content: `Pipe ${pipe.name} was saved.` });
        openDetails();
      }}
    />
  );
}

export function EditPipePage() {
  const { name = '' } = useParams();
  const query = usePipe(name);

  // The wizard brings its own headings
  if (query.data) return <EditPipeForm pipe={query.data} />;
  return (
    <ResourcePage
      resourceType="pipe"
      name={name}
      query={query}
      backHref={eventbridgePaths.pipes}
      backText="Pipes"
    >
      {() => null}
    </ResourcePage>
  );
}
