import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { ExecutionRolePicker } from '../components/ExecutionRolePicker';
import { QueryState } from '../components/QueryState';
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
  type WebRevisionDetail,
} from './web-functions-api';

const ROLE_ARN_PATTERN = /^arn:aws:iam::\d{12}:role\/.+$/;

function RevisionForm({ name, latest }: { name: string; latest: WebRevisionDetail }) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const createRevision = useCreateWebRevision(name);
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
    createRevision.mutate(toCreateRevisionInput(draft, roleArn), {
      onSuccess: () => {
        notify({ type: 'success', content: `A new revision of ${name} was created.` });
        navigate(backPath);
      },
      onError: (error) => reportError(error, 'Failed to create the revision'),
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
        </SpaceBetween>
      </Form>
    </form>
  );
}

function LatestRevisionForm({ name, revisionId }: { name: string; revisionId: string }) {
  const latest = useWebRevision(name, revisionId);
  return (
    <QueryState query={latest} resourceLabel="revision">
      {(revision) => <RevisionForm name={name} latest={revision} />}
    </QueryState>
  );
}

export function CreateRevisionPage() {
  const { webFunction: name = '' } = useParams();
  const query = useWebFunction(name);
  return (
    <QueryState
      query={query}
      resourceLabel="Web Function"
      notFound={{ name: name, backHref: lambdaPaths.webFunctions, backText: 'Go to Web Functions' }}
    >
      {(webFunction) => {
        const [latest] = webFunction.revisions;
        return latest ? (
          <LatestRevisionForm name={name} revisionId={latest.revisionId} />
        ) : (
          <RevisionForm
            name={name}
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
    </QueryState>
  );
}
