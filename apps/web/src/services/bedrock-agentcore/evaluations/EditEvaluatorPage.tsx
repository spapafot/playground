import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { ChangedAlert } from '../components/ChangedAlert';
import { updateFailure } from '../components/update-failure';
import { useRebasedForm } from '../components/use-rebased-form';
import { evaluationPaths } from './evaluations-paths';
import { evaluationKeys, useEvaluator, useUpdateEvaluator } from './evaluations-queries';
import type { Evaluator } from './evaluations-types';
import {
  evaluatorChanges,
  evaluatorFormValues,
  hasEvaluatorErrors,
  rebaseEvaluatorValues,
  validateEvaluatorChanges,
} from './evaluator-form';
import { EvaluatorFormFields } from './EvaluatorFormFields';
import { EvaluatorNotFound } from './EvaluatorNotFound';

/** Sends only what the user changed: an evaluator can hold settings that this form lacks. */
function EditEvaluatorForm({ evaluator }: { evaluator: Evaluator }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const updateEvaluator = useUpdateEvaluator(evaluator.id);
  const { opened, values, change, replaced, reloadAfter } = useRebasedForm({
    queryKey: evaluationKeys.evaluator(evaluator.id),
    openedWith: evaluator,
    toValues: evaluatorFormValues,
    rebase: rebaseEvaluatorValues,
  });
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateEvaluatorChanges(opened, values);
  const detailsPath = evaluationPaths.evaluator(evaluator.id);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasEvaluatorErrors(errors)) return;
    const changes = evaluatorChanges(opened, values);
    if (!changes) {
      navigate(detailsPath);
      return;
    }
    updateEvaluator.mutate(changes, {
      onSuccess: ({ name }) => {
        notify({ type: 'success', content: `Evaluator ${name} updated.` });
        navigate(detailsPath);
      },
      onError: (error) => {
        if (!reloadAfter(error)) notify(updateFailure(error, `evaluator ${evaluator.name}`));
      },
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={<Header variant="h1">Edit {evaluator.name}</Header>}
        actions={
          <FormActions
            submitLabel="Save changes"
            isSubmitting={updateEvaluator.isPending}
            onCancel={() => navigate(detailsPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <EvaluatorFormFields
            values={values}
            errors={hasSubmitted ? errors : null}
            onChange={change}
            stored={opened}
          />
          <ChangedAlert setting="The evaluator" replaced={replaced} />
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** Built without a capture. */
export function EditEvaluatorPage() {
  const { evaluatorId = '' } = useParams();
  const query = useEvaluator(evaluatorId);
  const { error, refetch } = query;
  const evaluator = freshData(query);

  if (isNotFound(error)) return <EvaluatorNotFound id={evaluatorId} />;
  if (error) {
    return (
      <ResourceErrorAlert error={error} resourceLabel="evaluator" onRetry={() => void refetch()} />
    );
  }
  if (!evaluator) return <LoadingState text="Loading evaluator" />;
  return <EditEvaluatorForm evaluator={evaluator} />;
}
