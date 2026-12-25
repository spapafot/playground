import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { type FormEvent, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { LoadingState } from '../../../components/LoadingState';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useNotifications } from '../../../shell/notifications';
import { updateFailure } from '../components/update-failure';
import { evaluationPaths } from './evaluations-paths';
import { evaluationKeys, useEvaluator, useUpdateEvaluator } from './evaluations-queries';
import type { Evaluator } from './evaluations-types';
import {
  evaluatorChanges,
  type EvaluatorFormValues,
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
  const {
    state: opened,
    hasChanged,
    reloadAfter,
  } = useLoadedState(evaluationKeys.evaluator(evaluator.id), evaluator);
  const [values, setValues] = useState<EvaluatorFormValues>(() => evaluatorFormValues(evaluator));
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
        const isReloaded = reloadAfter(error, (stored) =>
          setValues((current) => rebaseEvaluatorValues(opened, current, stored)),
        );
        if (!isReloaded) notify(updateFailure(error, `evaluator ${evaluator.name}`));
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
            onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
            stored={opened}
          />
          {hasChanged && (
            <ChangedElsewhereAlert setting="The evaluator">
              The form now holds your changes on top of the current settings. Check them and save
              again.
            </ChangedElsewhereAlert>
          )}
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
