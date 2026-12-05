import Container from '@cloudscape-design/components/container';
import ExpandableSection from '@cloudscape-design/components/expandable-section';
import Form from '@cloudscape-design/components/form';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import RadioGroup from '@cloudscape-design/components/radio-group';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { InfoLink } from '../../../components/InfoLink';
import { LoadingState } from '../../../components/LoadingState';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FunctionPageState } from '../components/FunctionPageState';
import { lambdaPaths } from '../lambda-paths';
import { useFunction, useFunctionUrl, usePutFunctionUrl } from '../lambda-queries';
import type {
  FunctionDetail,
  FunctionUrlAuthType,
  FunctionUrlConfig,
  FunctionUrlInvokeMode,
} from '../lambda-types';

const AUTH_TYPES = [
  {
    value: 'AWS_IAM',
    label: 'AWS_IAM',
    description: 'Only authenticated IAM users and roles can make requests to your function URL.',
  },
  {
    value: 'NONE',
    label: 'NONE',
    description:
      "Lambda won't perform IAM authentication on requests to your function URL. The URL endpoint will be public unless you implement your own authorization logic in your function.",
  },
];

const INVOKE_MODES = [
  {
    value: 'BUFFERED',
    label: 'BUFFERED (default)',
    description: 'Invoke your function using the Invoke API. Payloads are limited to 6 MB.',
  },
  {
    value: 'RESPONSE_STREAM',
    label: 'RESPONSE_STREAM',
    description: 'Stream your function results as they become available.',
  },
];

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
  const [authType, setAuthType] = useState<FunctionUrlAuthType>(
    existing?.authType === 'NONE' ? 'NONE' : 'AWS_IAM',
  );
  const [invokeMode, setInvokeMode] = useState<FunctionUrlInvokeMode>(
    existing?.invokeMode === 'RESPONSE_STREAM' ? 'RESPONSE_STREAM' : 'BUFFERED',
  );
  const backPath = lambdaPaths.function(functionName, 'configure', 'url');

  function submit(event: FormEvent): void {
    event.preventDefault();
    putUrl.mutate(
      { authType, invokeMode },
      {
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
      },
    );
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
          <SpaceBetween size="l">
            <FormField label="Auth type" description="Choose the auth type for your function URL.">
              <RadioGroup
                value={authType}
                items={AUTH_TYPES}
                ariaLabel="Auth type"
                onChange={({ detail }) => setAuthType(detail.value as FunctionUrlAuthType)}
              />
            </FormField>
            <ExpandableSection headerText="Additional settings">
              <FormField label="Invoke mode" info={<InfoLink topic="Invoke mode" />}>
                <RadioGroup
                  value={invokeMode}
                  items={INVOKE_MODES}
                  ariaLabel="Invoke mode"
                  onChange={({ detail }) => setInvokeMode(detail.value as FunctionUrlInvokeMode)}
                />
              </FormField>
            </ExpandableSection>
          </SpaceBetween>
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

/** Built without a capture: create or edit the function URL. CORS settings are left out. */
export function EditFunctionUrlPage() {
  const { name: functionName = '' } = useParams();
  const query = useFunction(functionName);
  return (
    <FunctionPageState functionName={functionName} query={query}>
      {(functionDetail) => <FunctionUrlFormLoader functionDetail={functionDetail} />}
    </FunctionPageState>
  );
}
