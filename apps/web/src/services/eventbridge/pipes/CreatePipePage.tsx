import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';

import { useNotifications } from '../../../shell/notifications';
import { toTagMap } from '../../../utils/tags';
import { eventbridgePaths, SOURCE_QUERY_PARAMETER } from '../eventbridge-paths';
import { createPipeFormValues } from './pipe-form-model';
import { useCreatePipe } from './pipes-queries';
import { PipeWizard } from './PipeWizard';

export function CreatePipePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { notify } = useNotifications();
  const createPipe = useCreatePipe();
  // Only the queue page links here with a source
  const queueArn = searchParams.get(SOURCE_QUERY_PARAMETER);
  const [values, setValues] = useState(() =>
    createPipeFormValues(queueArn ? { kind: 'sqs', arn: queueArn } : undefined),
  );

  return (
    <PipeWizard
      mode="create"
      values={values}
      onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
      onCancel={() => navigate(eventbridgePaths.pipes)}
      onSave={async (input) => {
        const name = values.name.trim();
        await createPipe.mutateAsync({
          ...input,
          name,
          sourceArn: values.source.arn.trim(),
          state: values.startsImmediately ? 'RUNNING' : 'STOPPED',
          tags: toTagMap(values.tags),
        });
        notify({ type: 'success', content: `Pipe ${name} was created successfully.` });
        navigate(eventbridgePaths.pipe(name));
      }}
    />
  );
}
