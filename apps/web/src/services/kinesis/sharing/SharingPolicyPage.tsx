import Container from '@cloudscape-design/components/container';
import Header from '@cloudscape-design/components/header';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { isNotFound } from '../../../api/client';
import { freshData } from '../../../api/fresh-data';
import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedPolicyAlert } from '../../../components/ChangedPolicyAlert';
import { InfoLink } from '../../../components/InfoLink';
import { JsonEditor } from '../../../components/JsonEditor';
import { LoadingState } from '../../../components/LoadingState';
import { NotFoundState } from '../../../components/NotFoundState';
import { OpenedForm } from '../../../components/OpenedForm';
import { ResourceErrorAlert } from '../../../components/ResourceErrorAlert';
import { useFormFlash } from '../../../shell/use-form-flash';
import { getJsonErrorText, indentJson } from '../../../utils/json';
import { EditPageFrame } from '../edit/EditPageFrame';
import { kinesisPaths } from '../kinesis-paths';
import { kinesisKeys, useSaveSharingPolicy, useSharingPolicy } from '../kinesis-queries';
import type { DataStreamDetails, PolicySubject } from '../kinesis-types';
import { StreamState } from '../StreamState';
import { starterPolicy } from './starter-policy';

const EDITOR_HEIGHT_PX = 420;

function consumerName(consumerId: string): string {
  return consumerId.slice(0, consumerId.lastIndexOf(':'));
}

interface PolicyFormProps {
  stream: DataStreamDetails;
  subject: PolicySubject;
  openedPolicy: string | null;
}

function PolicyForm({ stream, subject, openedPolicy }: PolicyFormProps) {
  const { consumerId } = subject;
  const navigate = useNavigate();
  const { reportFailure, reportSuccess } = useFormFlash('save-sharing-policy');
  const save = useSaveSharingPolicy(subject);
  const {
    state: loaded,
    hasChanged,
    reloadAfter,
  } = useLoadedState(kinesisKeys.policy(subject), openedPolicy);
  const [text, setText] = useState(() =>
    openedPolicy === null
      ? starterPolicy(
          consumerId ? `${stream.arn}/consumer/${consumerId}` : stream.arn,
          consumerId !== undefined,
        )
      : indentJson(openedPolicy),
  );
  const [showErrors, setShowErrors] = useState(false);
  const jsonError = text.trim() ? getJsonErrorText(text) : 'Enter a policy.';
  const verb = openedPolicy === null ? 'Create' : 'Edit';
  const subjectType = consumerId ? 'consumer' : 'data stream';
  const subjectName = consumerId ? consumerName(consumerId) : stream.name;
  const tab = consumerId ? 'consumers' : 'sharing';

  function submit(): void {
    setShowErrors(true);
    if (jsonError) return;
    save.mutate(
      { policy: text, loaded },
      {
        onSuccess: () => {
          reportSuccess(`The sharing policy of ${subjectName} was saved.`);
          navigate(kinesisPaths.stream(stream.name, tab));
        },
        onError: (error) => {
          if (!reloadAfter(error)) reportFailure(error, 'Failed to save the sharing policy');
        },
      },
    );
  }

  return (
    <EditPageFrame
      streamName={stream.name}
      title={`${verb} ${subjectType} sharing policy`}
      tab={tab}
      isSaving={save.isPending || save.isSuccess}
      onSubmit={submit}
    >
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Resource based policy" />}
            description={`Who may use the ${subjectType} ${subjectName}, as JSON.`}
          >
            Policy
          </Header>
        }
      >
        <JsonEditor
          value={text}
          ariaLabel="Sharing policy"
          height={EDITOR_HEIGHT_PX}
          errorText={showErrors ? jsonError : undefined}
          onChange={setText}
        />
      </Container>
      {hasChanged && <ChangedPolicyAlert policyName="sharing policy" storedPolicy={loaded} />}
    </EditPageFrame>
  );
}

function PolicyEditor({ stream, subject }: Omit<PolicyFormProps, 'openedPolicy'>) {
  const query = useSharingPolicy(subject);
  const policy = freshData(query);
  if (isNotFound(query.error)) {
    return (
      <NotFoundState
        title="Consumer not found"
        message={`There is no such consumer of ${stream.name}. It may have been deregistered.`}
        backHref={kinesisPaths.stream(stream.name, 'consumers')}
        backText="Consumers"
      />
    );
  }
  if (policy !== undefined) {
    return (
      <OpenedForm openedWith={policy}>
        {(openedPolicy) => (
          <PolicyForm stream={stream} subject={subject} openedPolicy={openedPolicy} />
        )}
      </OpenedForm>
    );
  }
  if (query.error && !query.isFetching) {
    return (
      <ResourceErrorAlert
        error={query.error}
        resourceLabel="the sharing policy"
        onRetry={() => void query.refetch()}
      />
    );
  }
  return <LoadingState text="Loading sharing policy" />;
}

/** The policy of a data stream or of one of its consumers. Built without a capture. */
export function SharingPolicyPage() {
  const { streamName = '', consumerId } = useParams();
  return (
    <StreamState name={streamName}>
      {(stream) => <PolicyEditor stream={stream} subject={{ streamName, consumerId }} />}
    </StreamState>
  );
}
