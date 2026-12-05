import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Multiselect from '@cloudscape-design/components/multiselect';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Textarea from '@cloudscape-design/components/textarea';
import { useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';

import { FormActions } from '../../../../components/FormActions';
import { InfoLink } from '../../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../../shell/notifications';
import { identityMemoryPaths } from '../identity-memory-paths';
import { useStartBatchEvaluation } from '../identity-memory-queries';
import {
  type BatchEvaluationFormValues,
  BUILTIN_EVALUATOR_IDS,
  EMPTY_BATCH_EVALUATION_FORM,
  EVALUATORS_CONSTRAINT,
  hasBatchEvaluationFormErrors,
  NAME_CONSTRAINT,
  ONE_PER_LINE,
  toStartBatchEvaluationInput,
  validateBatchEvaluationForm,
} from './batch-evaluation-form';

const EVALUATOR_OPTIONS = BUILTIN_EVALUATOR_IDS.map((id) => ({ value: id, label: id }));
const LIST_ROWS = 3;

function optional(label: string): ReactNode {
  return (
    <>
      {label} - <i>optional</i>
    </>
  );
}

/** Built without a capture: a batch evaluation of the agent traces in CloudWatch Logs. */
export function CreateBatchEvaluationPage() {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const startEvaluation = useStartBatchEvaluation();
  const [values, setValues] = useState<BatchEvaluationFormValues>(EMPTY_BATCH_EVALUATION_FORM);
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const errors = validateBatchEvaluationForm(values);
  const shownErrors = hasSubmitted ? errors : null;

  function change(changes: Partial<BatchEvaluationFormValues>): void {
    setValues((current) => ({ ...current, ...changes }));
  }

  function submit(event: FormEvent): void {
    event.preventDefault();
    setHasSubmitted(true);
    if (hasBatchEvaluationFormErrors(errors)) return;
    startEvaluation.mutate(toStartBatchEvaluationInput(values), {
      onSuccess: (evaluation) => {
        notify({ type: 'success', content: `Batch evaluation ${evaluation.name} started.` });
        navigate(identityMemoryPaths.batchEvaluation(evaluation.id));
      },
      onError: (error) => reportError(error, 'Failed to create batch evaluation'),
    });
  }

  function listField(
    key: 'serviceNames' | 'logGroupNames' | 'logGroupNamePrefixes' | 'sessionIds',
    label: ReactNode,
    description: string,
    placeholder: string,
  ) {
    return (
      <FormField
        label={label}
        description={description}
        constraintText={ONE_PER_LINE}
        errorText={shownErrors?.[key]}
      >
        <Textarea
          value={values[key]}
          rows={LIST_ROWS}
          placeholder={placeholder}
          invalid={Boolean(shownErrors?.[key])}
          onChange={({ detail }) => change({ [key]: detail.value })}
        />
      </FormField>
    );
  }

  return (
    <form onSubmit={submit} noValidate>
      <Form
        header={
          <Header
            variant="h1"
            info={<InfoLink topic="Create batch evaluation" />}
            description="Assess the traces of your agent's sessions with built-in evaluators."
          >
            Create batch evaluation
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create batch evaluation"
            isSubmitting={startEvaluation.isPending}
            onCancel={() => navigate(identityMemoryPaths.evaluations)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Batch evaluation details</Header>}>
            <SpaceBetween size="l">
              <FormField
                label="Name"
                constraintText={NAME_CONSTRAINT}
                errorText={shownErrors?.name}
              >
                <Input
                  value={values.name}
                  placeholder="Enter a name"
                  invalid={Boolean(shownErrors?.name)}
                  onChange={({ detail }) => change({ name: detail.value })}
                />
              </FormField>
              <FormField
                label={optional('Description')}
                constraintText="Up to 200 characters."
                errorText={shownErrors?.description}
              >
                <Textarea
                  value={values.description}
                  rows={2}
                  placeholder="Enter a description"
                  invalid={Boolean(shownErrors?.description)}
                  onChange={({ detail }) => change({ description: detail.value })}
                />
              </FormField>
            </SpaceBetween>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="Each evaluator scores the sessions of the data source."
              >
                Evaluators
              </Header>
            }
          >
            <FormField
              label="Evaluators"
              constraintText={EVALUATORS_CONSTRAINT}
              errorText={shownErrors?.evaluatorIds}
            >
              <Multiselect
                selectedOptions={EVALUATOR_OPTIONS.filter((option) =>
                  values.evaluatorIds.includes(option.value),
                )}
                options={EVALUATOR_OPTIONS}
                placeholder="Choose evaluators"
                invalid={Boolean(shownErrors?.evaluatorIds)}
                onChange={({ detail }) =>
                  change({
                    evaluatorIds: detail.selectedOptions.map((option) => option.value ?? ''),
                  })
                }
              />
            </FormField>
          </Container>
          <Container
            header={
              <Header
                variant="h2"
                description="The agent traces to evaluate, from CloudWatch Logs."
              >
                Data source
              </Header>
            }
          >
            <SpaceBetween size="l">
              {listField(
                'serviceNames',
                'Service names',
                'The service names of the agents in their traces, for example <agent name>.DEFAULT.',
                '<agent name>.DEFAULT',
              )}
              {listField(
                'logGroupNames',
                optional('Log group names'),
                'The log groups that hold the traces.',
                '/aws/bedrock-agentcore/runtimes/<runtime id>',
              )}
              {listField(
                'logGroupNamePrefixes',
                optional('Log group name prefixes'),
                'Every log group whose name starts with one of these.',
                '/aws/bedrock-agentcore/',
              )}
              {listField(
                'sessionIds',
                optional('Session IDs'),
                'Evaluate only these sessions.',
                '<session id>',
              )}
            </SpaceBetween>
          </Container>
        </SpaceBetween>
      </Form>
    </form>
  );
}
