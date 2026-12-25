import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { RouterLink } from '../../../components/RouterLink';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ExecutionRolePicker } from '../components/ExecutionRolePicker';
import { FormQueryState } from '../components/QueryState';
import { lambdaPaths } from '../lambda-paths';
import { CodeFields, ServiceFields } from './RevisionFields';
import {
  hasErrors,
  toCreateRevisionInput,
  toRevisionDraft,
  validateRevision,
  type RevisionDraft,
} from './web-function-form';
import {
  useCreateWebRevision,
  useWebFunction,
  useWebRevision,
  webKeys,
  type WebFunctionDetail,
  type WebRevisionDetail,
} from './web-functions-api';

const ROLE_ARN_PATTERN = /^arn:aws:iam::\d{12}:role\/.+$/;

interface RevisionFormProps {
  webFunction: WebFunctionDetail;
  /** The settings that the form starts from. */
  latest: WebRevisionDetail;
}

function RevisionForm({ webFunction, latest }: RevisionFormProps) {
  const { name } = webFunction;
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createRevision = useCreateWebRevision(name);
  const { state, hasChanged, reloadAfter } = useLoadedState(webKeys.detail(name), webFunction);
  const latestRevisionId = state.revisions[0]?.revisionId ?? null;
  const [draft, setDraft] = useState(() => toRevisionDraft(latest));
  const [roleArn, setRoleArn] = useState(latest.executionRoleArn ?? '');
  const [isSubmitted, setIsSubmitted] = useState(false);
  const errors = validateRevision(draft);
  const roleError = ROLE_ARN_PATTERN.test(roleArn) ? undefined : 'Choose a role.';
  const shownErrors = isSubmitted ? errors : {};
  const backPath = lambdaPaths.webFunction(name, 'revisions');
  const change = (changes: Partial<RevisionDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(errors) || roleError) return;
    const input = { ...toCreateRevisionInput(draft, roleArn), loaded: { latestRevisionId } };
    createRevision.mutate(input, {
      onSuccess: () => {
        notify({ type: 'success', content: `A new revision of ${name} was created.` });
        navigate(backPath);
      },
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to create the revision');
      },
    });
  }

  return (
    <form onSubmit={submit}>
      <Form
        header={
          <Header
            variant="h1"
            description="The settings start from the latest revision. Endpoints that deploy automatically serve the new revision once it is active."
          >
            Create revision
          </Header>
        }
        actions={
          <FormActions
            submitLabel="Create revision"
            isSubmitting={createRevision.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Code</Header>}>
            <CodeFields value={draft} errors={shownErrors} onChange={change} />
          </Container>
          <Container header={<Header variant="h2">Permissions</Header>}>
            <ExecutionRolePicker
              roleArn={roleArn}
              onChange={setRoleArn}
              errorText={isSubmitted ? roleError : undefined}
            />
          </Container>
          <Container header={<Header variant="h2">Configuration</Header>}>
            <ServiceFields value={draft} errors={shownErrors} onChange={change} />
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting="The latest revision">
              {latestRevisionId && (
                <>
                  Revision{' '}
                  <RouterLink href={lambdaPaths.webRevision(name, latestRevisionId)}>
                    {latestRevisionId}
                  </RouterLink>{' '}
                  is the latest now, and this form does not show its settings.{' '}
                </>
              )}
              Creating the revision again uses the settings above.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

function LatestRevisionForm({
  webFunction,
  revisionId,
}: {
  webFunction: WebFunctionDetail;
  revisionId: string;
}) {
  const latest = useWebRevision(webFunction.name, revisionId);
  return (
    <FormQueryState query={latest} resourceLabel="revision">
      {(revision) => <RevisionForm webFunction={webFunction} latest={revision} />}
    </FormQueryState>
  );
}

export function CreateRevisionPage() {
  const { webFunction: name = '' } = useParams();
  const query = useWebFunction(name);
  return (
    <FormQueryState
      query={query}
      resourceLabel="Web Function"
      notFound={{ name: name, backHref: lambdaPaths.webFunctions, backText: 'Go to Web Functions' }}
    >
      {(webFunction) => {
        const [latest] = webFunction.revisions;
        return latest ? (
          <LatestRevisionForm webFunction={webFunction} revisionId={latest.revisionId} />
        ) : (
          <RevisionForm
            webFunction={webFunction}
            latest={{
              revisionId: '',
              description: null,
              state: 'Active',
              stateReason: null,
              createdAt: null,
              s3Bucket: null,
              s3Key: null,
              runtime: null,
              executionRoleArn: null,
              timeoutSeconds: null,
              maxConcurrencyPerEnvironment: null,
              environment: {},
              networkConnectorArn: null,
              logGroup: null,
            }}
          />
        );
      }}
    </FormQueryState>
  );
}
