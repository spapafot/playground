import AttributeEditor from '@cloudscape-design/components/attribute-editor';
import Checkbox from '@cloudscape-design/components/checkbox';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormQueryState, QueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import {
  newEndpointDraft,
  RATE_LIMIT_VALUES,
  toCreateEndpointInput,
  toEndpointChanges,
  toEndpointDraft,
  validateEndpoint,
  type EndpointDraft,
  type EndpointErrors,
  type WeightRow,
} from './endpoint-form';
import { AUTH_TYPE_OPTIONS } from './web-format';
import { hasErrors } from './web-function-form';
import {
  useCreateWebEndpoint,
  useUpdateWebEndpoint,
  useWebEndpoint,
  useWebFunction,
  webKeys,
  type RevisionWeight,
  type WebAuthType,
  type WebEndpointDetail,
  type WebRevisionSummary,
} from './web-functions-api';

const NO_RATE_LIMIT = { value: '', label: 'No limit' };
const RATE_LIMIT_OPTIONS = [
  NO_RATE_LIMIT,
  ...RATE_LIMIT_VALUES.map((value) => ({
    value: String(value),
    label: value.toLocaleString('en-US'),
  })),
];

interface EndpointFieldsProps {
  draft: EndpointDraft;
  errors: EndpointErrors;
  revisions: WebRevisionSummary[];
  isNew: boolean;
  onChange: (changes: Partial<EndpointDraft>) => void;
}

function WeightsEditor({ draft, revisions, onChange }: EndpointFieldsProps) {
  const options = revisions.map((revision) => ({
    value: revision.revisionId,
    label: revision.revisionId,
    description: revision.description ?? undefined,
  }));
  const update = (index: number, changes: Partial<WeightRow>) =>
    onChange({
      weights: draft.weights.map((row, rowIndex) =>
        rowIndex === index ? { ...row, ...changes } : row,
      ),
    });
  return (
    <AttributeEditor<WeightRow>
      items={draft.weights}
      addButtonText="Add revision"
      removeButtonText="Remove"
      empty="The endpoint serves the latest revision."
      onAddButtonClick={() =>
        onChange({ weights: [...draft.weights, { revisionId: '', weight: '0' }] })
      }
      onRemoveButtonClick={({ detail }) =>
        onChange({ weights: draft.weights.filter((_row, index) => index !== detail.itemIndex) })
      }
      definition={[
        {
          label: 'Revision',
          control: (row, index) => (
            <Select
              ariaLabel={`Revision ${index + 1}`}
              selectedOption={options.find((option) => option.value === row.revisionId) ?? null}
              options={options}
              placeholder="Choose a revision"
              onChange={({ detail }) =>
                update(index, { revisionId: detail.selectedOption.value ?? '' })
              }
            />
          ),
        },
        {
          label: 'Weight (%)',
          control: (row, index) => (
            <Input
              type="number"
              inputMode="numeric"
              value={row.weight}
              ariaLabel={`Weight ${index + 1}`}
              onChange={({ detail }) => update(index, { weight: detail.value })}
            />
          ),
        },
      ]}
    />
  );
}

function EndpointFields(props: EndpointFieldsProps) {
  const { draft, errors, isNew, onChange } = props;
  return (
    <SpaceBetween size="l">
      <Container header={<Header variant="h2">Endpoint settings</Header>}>
        <SpaceBetween size="l">
          {isNew && (
            <FormField
              label="Endpoint name"
              constraintText="Up to 64 letters, numbers, hyphens and underscores."
              errorText={errors.name}
            >
              <Input
                value={draft.name}
                ariaLabel="Endpoint name"
                onChange={({ detail }) => onChange({ name: detail.value })}
              />
            </FormField>
          )}
          <FormField label="Description - optional">
            <Input
              value={draft.description}
              ariaLabel="Description"
              onChange={({ detail }) => onChange({ description: detail.value })}
            />
          </FormField>
          <FormField label="Auth type">
            <RadioGroup
              ariaLabel="Auth type"
              value={draft.authType}
              items={AUTH_TYPE_OPTIONS}
              onChange={({ detail }) => onChange({ authType: detail.value as WebAuthType })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Traffic</Header>}>
        <SpaceBetween size="l">
          <Checkbox
            checked={draft.autoDeploymentMode === 'LatestRevision'}
            description="The endpoint moves all traffic to each new revision once it is active."
            onChange={({ detail }) =>
              onChange({ autoDeploymentMode: detail.checked ? 'LatestRevision' : 'Disabled' })
            }
          >
            Deploy new revisions automatically
          </Checkbox>
          <FormField
            label="Revision weights"
            description="Split the traffic between revisions. The weights add up to 100."
            errorText={errors.weights}
          >
            <WeightsEditor {...props} />
          </FormField>
        </SpaceBetween>
      </Container>
      <Container header={<Header variant="h2">Limits</Header>}>
        <SpaceBetween size="l">
          <FormField
            label="Rate limit - optional"
            description="The most requests per second the endpoint accepts: up to 1,000 in steps of 100, then up to 10,000 in steps of 1,000."
          >
            <Select
              selectedOption={
                RATE_LIMIT_OPTIONS.find((option) => option.value === draft.rateLimit) ??
                NO_RATE_LIMIT
              }
              options={RATE_LIMIT_OPTIONS}
              ariaLabel="Rate limit"
              onChange={({ detail }) => onChange({ rateLimit: detail.selectedOption.value ?? '' })}
            />
          </FormField>
          <FormField
            label="Maximum environments - optional"
            description="The most execution environments that serve the endpoint at once."
            errorText={errors.maxEnvironments}
          >
            <Input
              type="number"
              inputMode="numeric"
              value={draft.maxEnvironments}
              ariaLabel="Maximum environments"
              onChange={({ detail }) => onChange({ maxEnvironments: detail.value })}
            />
          </FormField>
        </SpaceBetween>
      </Container>
    </SpaceBetween>
  );
}

interface EndpointFormProps {
  name: string;
  revisions: WebRevisionSummary[];
  initial: EndpointDraft;
  isNew: boolean;
  /** The weights of an endpoint that is edited. */
  weights?: RevisionWeight[];
}

function EndpointForm({ name, revisions, initial, isNew, weights = [] }: EndpointFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createEndpoint = useCreateWebEndpoint(name);
  const updateEndpoint = useUpdateWebEndpoint(name, initial.name);
  const [draft, setDraft] = useState(initial);
  const { state, hasChanged, reloadAfter } = useLoadedState<
    Pick<WebEndpointDetail, 'revisionWeights'>
  >(webKeys.endpoint(name, initial.name), { revisionWeights: weights });
  const storedWeights = state.revisionWeights;
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateEndpoint(draft, isNew);
  const backPath = lambdaPaths.webFunction(name, 'endpoints');
  const isSubmitting = createEndpoint.isPending || updateEndpoint.isPending;

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(errors)) return;
    const callbacks = {
      onSuccess: () => {
        notify({
          type: 'success',
          content: `The endpoint ${draft.name} was ${isNew ? 'created' : 'updated'}.`,
        });
        navigate(backPath);
      },
      onError: (error: ApiError) => {
        if (reloadAfter(error)) return;
        reportError(error, `Failed to ${isNew ? 'create' : 'update'} the endpoint`);
      },
    };
    if (isNew) {
      createEndpoint.mutate(toCreateEndpointInput(draft), callbacks);
      return;
    }
    const changes = toEndpointChanges(initial, draft, storedWeights);
    if (Object.keys(changes).length === 0) navigate(backPath);
    else updateEndpoint.mutate(changes, callbacks);
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header variant="h1">
            {isNew ? 'Create endpoint' : `Edit endpoint ${initial.name}`}
          </Header>
        }
        actions={
          <FormActions
            submitLabel={isNew ? 'Create endpoint' : 'Save'}
            isSubmitting={isSubmitting}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <EndpointFields
            draft={draft}
            errors={isSubmitted ? errors : {}}
            revisions={revisions}
            isNew={isNew}
            onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
          />
          {hasChanged && (
            <ChangedElsewhereAlert setting="The revision weights of this endpoint">
              They are now{' '}
              {storedWeights
                .map(({ revisionId, weight }) => `${weight}% to ${revisionId}`)
                .join(', ')}
              . Saving again replaces them with yours.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

export function CreateEndpointPage() {
  const { webFunction: name = '' } = useParams();
  const query = useWebFunction(name);
  return (
    <QueryState
      query={query}
      resourceLabel="Web Function"
      notFound={{ name: name, backHref: lambdaPaths.webFunctions, backText: 'Go to Web Functions' }}
    >
      {(webFunction) => (
        <EndpointForm
          name={name}
          revisions={webFunction.revisions}
          initial={newEndpointDraft(webFunction.revisions[0]?.revisionId)}
          isNew
        />
      )}
    </QueryState>
  );
}

function EditEndpointForm({ name, endpointName }: { name: string; endpointName: string }) {
  const endpoint = useWebEndpoint(name, endpointName);
  const webFunction = useWebFunction(name);
  return (
    <FormQueryState
      query={endpoint}
      resourceLabel="endpoint"
      notFound={{
        name: endpointName,
        backHref: lambdaPaths.webFunction(name, 'endpoints'),
        backText: `Go to ${name}`,
      }}
    >
      {(detail) => (
        <EndpointForm
          name={name}
          revisions={webFunction.data?.revisions ?? []}
          initial={toEndpointDraft(detail)}
          isNew={false}
          weights={detail.revisionWeights}
        />
      )}
    </FormQueryState>
  );
}

export function EditEndpointPage() {
  const { webFunction: name = '', endpoint = '' } = useParams();
  return <EditEndpointForm name={name} endpointName={endpoint} />;
}
