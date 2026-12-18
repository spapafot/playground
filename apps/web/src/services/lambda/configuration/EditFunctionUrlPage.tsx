import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FunctionPageState } from '../components/FunctionPageState';
import { lambdaPaths } from '../lambda-paths';
import { useFunction, useFunctionUrl, usePutFunctionUrl } from '../lambda-queries';
import type { FunctionDetail, FunctionUrlConfig, FunctionUrlInput } from '../lambda-types';
import { hasCorsErrors, validateCors } from './function-url-cors';
import { FunctionUrlFields } from './FunctionUrlFields';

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
  const putUrl = usePutFunctionUrl(functionName);
  const [value, setValue] = useState<Required<FunctionUrlInput>>({
    authType: existing?.authType === 'NONE' ? 'NONE' : 'AWS_IAM',
    invokeMode: existing?.invokeMode === 'RESPONSE_STREAM' ? 'RESPONSE_STREAM' : 'BUFFERED',
    cors: existing?.cors ?? null,
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const corsErrors = isSubmitted ? validateCors(value.cors) : {};
  const backPath = lambdaPaths.function(functionName, 'configure', 'url');

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasCorsErrors(validateCors(value.cors))) return;
    putUrl.mutate(value, {
      onSuccess: () => {
        notify({
          type: 'success',
          content: existing
            ? `Function URL updated for function ${functionName}.`
            : `Function URL created for function ${functionName}.`,
        });
        navigate(backPath);
      },
      onError: (error) => reportError(error, 'Failed to save the function URL'),
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={<Header variant="h1">Configure Function URL</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={putUrl.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <Container
          header={
            <Header variant="h2" info={<InfoLink topic="Function URL" />}>
              Function URL
            </Header>
          }
        >
          <FunctionUrlFields value={value} corsErrors={corsErrors} onChange={setValue} />
        </Container>
      </Form>
    </form>
  );
}

function FunctionUrlFormLoader({ functionDetail }: { functionDetail: FunctionDetail }) {
  const { data, isPending } = useFunctionUrl(functionDetail.functionName);
  if (isPending) return <LoadingState text="Loading function URL" />;
  return <FunctionUrlForm functionDetail={functionDetail} existing={data ?? null} />;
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
