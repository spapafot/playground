import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState } from 'react';
import { useParams } from 'react-router-dom';

import { changedValues, orUnchanged } from '../components/changed-values';
import { DescriptionField } from '../components/DescriptionField';
import { EditResourceForm } from '../components/EditResourceForm';
import { ResourceDetailLayout } from '../components/ResourceDetailLayout';
import { trafficMirrorSessionPaths } from '../vpc-paths';
import { MODIFY_TITLE, type SessionDraft, toSessionDraft, toSessionSettings } from './session-form';
import { AdditionalSettings, MirrorTargetField } from './SessionFields';
import type { TrafficMirrorSessionSummary } from './sessions-api';
import { useTrafficMirrorSession, useUpdateTrafficMirrorSession } from './sessions-queries';

function ModifyForm({ session }: { session: TrafficMirrorSessionSummary }) {
  const { trafficMirrorSessionId: id } = session;
  const [opened] = useState(() => toSessionDraft(session));
  const [draft, setDraft] = useState(opened);
  const update = (changes: Partial<SessionDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function toInput() {
    const settings = toSessionSettings(draft);
    return settings && orUnchanged(changedValues(toSessionSettings(opened) ?? {}, settings));
  }

  return (
    <EditResourceForm
      flashId={`vpc-modify-${id}`}
      update={useUpdateTrafficMirrorSession(id)}
      toInput={toInput}
      successText={`Traffic mirror session ${id} was modified.`}
      failureHeader={`Failed to modify ${id}`}
      returnPath={trafficMirrorSessionPaths.details(id)}
    >
      {(showErrors) => [
        <Container
          key="settings"
          header={<Header variant="h2">Traffic mirror session settings</Header>}
        >
          <SpaceBetween size="l">
            <DescriptionField
              value={draft.description}
              showErrors={showErrors}
              onChange={(description) => update({ description })}
            />
            <FormField label="Mirror source">{session.networkInterfaceId}</FormField>
            <MirrorTargetField draft={draft} showErrors={showErrors} onChange={update} />
          </SpaceBetween>
        </Container>,
        <AdditionalSettings
          key="additional"
          draft={draft}
          showErrors={showErrors}
          onChange={update}
        />,
      ]}
    </EditResourceForm>
  );
}

export function ModifyTrafficMirrorSessionPage() {
  const { trafficMirrorSessionId = '' } = useParams();
  return (
    <ResourceDetailLayout
      id={trafficMirrorSessionId}
      heading={MODIFY_TITLE}
      resourceType="traffic mirror session"
      query={useTrafficMirrorSession(trafficMirrorSessionId)}
      listHref={trafficMirrorSessionPaths.list}
      listTitle="Traffic mirror sessions"
    >
      {(session) => <ModifyForm session={session} />}
    </ResourceDetailLayout>
  );
}
