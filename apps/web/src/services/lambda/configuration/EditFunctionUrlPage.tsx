import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import type { ApiError } from '../../../api/client';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { changedFields } from '../../../utils/changed-fields';
import { FunctionPageState } from '../components/FunctionPageState';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import {
  lambdaQueryKeys,
  useCreateFunctionUrl,
  useFunction,
  useFunctionUrl,
  useUpdateFunctionUrl,
} from '../lambda-queries';
import type {
  FunctionDetail,
  FunctionUrlConfig,
  FunctionUrlInput,
  FunctionUrlUpdate,
} from '../lambda-types';
import {
  describeCorsConflict,
  hasCorsErrors,
  loadedCorsFor,
  validateCors,
} from './function-url-cors';
import { FunctionUrlFields } from './FunctionUrlFields';

type FunctionUrlValues = Required<FunctionUrlInput>;

function initialValues(existing: FunctionUrlConfig | null): FunctionUrlValues {
  return {
    authType: existing?.authType === 'NONE' ? 'NONE' : 'AWS_IAM',
    invokeMode: existing?.invokeMode === 'RESPONSE_STREAM' ? 'RESPONSE_STREAM' : 'BUFFERED',
    cors: existing?.cors ?? null,
  };
}

/**
 * CORS that stays on is compared field by field, because Lambda has it as one setting. Once it was
 * turned on or off elsewhere, the typed settings are compared with the `stored` ones.
 */
function toFunctionUrlUpdate(
  existing: FunctionUrlConfig,
  value: FunctionUrlValues,
  stored: FunctionUrlConfig,
): FunctionUrlUpdate {
  const changes: FunctionUrlUpdate = changedFields(initialValues(existing), value);
  if (!changes.cors) return changes;
  if (existing.cors && stored.cors) {
    const cors = changedFields(existing.cors, changes.cors);
    return { ...changes, cors, loaded: { cors: loadedCorsFor(cors, existing.cors, stored.cors) } };
  }
  return {
    ...changes,
    cors: stored.cors ? changedFields(stored.cors, changes.cors) : changes.cors,
    loaded: { cors: stored.cors },
  };
}

function FunctionUrlForm({
  functionDetail,
  existing,
}: {
  functionDetail: FunctionDetail;
  existing: FunctionUrlConfig | null;
}) {
  const { functionName } = functionDetail;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createUrl = useCreateFunctionUrl(functionName);
  const updateUrl = useUpdateFunctionUrl(functionName);
  const {
    state: stored,
    hasChanged,
    reloadAfter,
  } = useLoadedState(lambdaQueryKeys.functionUrl(functionName), existing);
  const [value, setValue] = useState(() => initialValues(existing));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const corsErrors = isSubmitted ? validateCors(value.cors) : {};
  const backPath = lambdaPaths.function(functionName, 'configure', 'url');

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasCorsErrors(validateCors(value.cors))) return;
    const callbacks = {
      onSuccess: () => {
        notify({
          type: 'success',
          content: existing
            ? `Function URL updated for function ${functionName}.`
            : `Function URL created for function ${functionName}.`,
        });
        navigate(backPath);
      },
      onError: (error: ApiError) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to save the function URL');
      },
    };
    if (!existing) {
      createUrl.mutate(value, callbacks);
      return;
    }
    const changes = toFunctionUrlUpdate(existing, value, stored ?? existing);
    if (Object.keys(changes).length === 0) navigate(backPath);
    else updateUrl.mutate(changes, callbacks);
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Configure Function URL</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={createUrl.isPending || updateUrl.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container
            header={
              <Header variant="h2" info={<InfoLink topic="Function URL" />}>
                Function URL
              </Header>
            }
          >
            <FunctionUrlFields value={value} corsErrors={corsErrors} onChange={setValue} />
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting="The CORS settings of this function URL">
              {describeCorsConflict(existing?.cors ?? null, stored?.cors ?? null, value.cors)}
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

function FunctionUrlFormLoader({ functionDetail }: { functionDetail: FunctionDetail }) {
  const query = useFunctionUrl(functionDetail.functionName);
  return (
    <FormQueryState query={query} resourceLabel="function URL">
      {(existing) => <FunctionUrlForm functionDetail={functionDetail} existing={existing} />}
    </FormQueryState>
  );
}

/** Built without a capture: create or edit the function URL. */
export function EditFunctionUrlPage() {
  const { name: functionName = '' } = useParams();
  const query = useFunction(functionName);
  return (
    <FunctionPageState functionName={functionName} query={query}>
      {(functionDetail) => <FunctionUrlFormLoader functionDetail={functionDetail} />}
    </FunctionPageState>
  );
}
