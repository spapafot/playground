import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { type FormEvent, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { suggestName } from '../components/suggested-names';
import { evaluationPaths } from './evaluations-paths';
import { useCreateEvaluator } from './evaluations-queries';
import {
  EMPTY_EVALUATOR_FORM,
  EVALUATOR_NAME_PREFIX,
  type EvaluatorFormValues,
  hasEvaluatorErrors,
  toCreateEvaluatorInput,
  validateEvaluatorForm,
} from './evaluator-form';
import { EvaluatorFormFields } from './EvaluatorFormFields';
import { EVALUATOR_LIMITATION } from './limitations';

export function CreateEvaluatorPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createEvaluator = useCreateEvaluator();
  const [values, setValues] = useState<EvaluatorFormValues>(() => ({
    ...EMPTY_EVALUATOR_FORM,
    name: suggestName(EVALUATOR_NAME_PREFIX),
  }));
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateEvaluatorForm(values);

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasEvaluatorErrors(errors)) return;
    createEvaluator.mutate(toCreateEvaluatorInput(values), {
      onSuccess: ({ id, name }) => {
        notify({ type: 'success', content: `Evaluator ${name} created.` });
        navigate(evaluationPaths.evaluator(id));
      },
      onError: (error) => reportError(error, 'Failed to create evaluator'),
    });
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header variant="h1" description={EVALUATOR_LIMITATION}>
            Create custom evaluator
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create custom evaluator"
            isSubmitting={createEvaluator.isPending}
            onCancel={() => navigate(evaluationPaths.tab('evaluators'))}
          />
        }
      >
        <EvaluatorFormFields
          values={values}
          errors={hasSubmitted ? errors : null}
          onChange={(changes) => setValues((current) => ({ ...current, ...changes }))}
        />
      </Form>
    </form>
  );
}
