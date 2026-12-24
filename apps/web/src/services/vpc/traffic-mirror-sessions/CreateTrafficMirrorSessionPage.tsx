import { useState } from 'react';

import { CreateResourceForm } from '../components/CreateResourceForm';
import { DescriptionField } from '../components/DescriptionField';
import { trafficMirrorSessionPaths } from '../vpc-paths';
import { MirrorSourceField } from './MirrorSourceField';
import { NEW_SESSION, type SessionDraft, toSessionSettings } from './session-form';
import { AdditionalSettings, MirrorTargetField } from './SessionFields';
import { useCreateTrafficMirrorSession } from './sessions-queries';

export function CreateTrafficMirrorSessionPage() {
  const [sourceId, setSourceId] = useState<string | null>(null);
  const [draft, setDraft] = useState(NEW_SESSION);
  const update = (changes: Partial<SessionDraft>) =>
    setDraft((current) => ({ ...current, ...changes }));

  function toSettings() {
    const settings = toSessionSettings(draft);
    return settings && sourceId ? { ...settings, networkInterfaceId: sourceId } : null;
  }

  return (
    <CreateResourceForm
      resourceType="traffic mirror session"
      description="A traffic mirror session copies the traffic of a mirror source to a mirror target."
      paths={trafficMirrorSessionPaths}
      emulatorLimit="traffic-mirroring"
      namePlaceholder="my-traffic-mirror-session-01"
      creation={useCreateTrafficMirrorSession()}
      toSettings={toSettings}
      getId={(session) => session.trafficMirrorSessionId}
      renderSections={(showErrors) => (
        <AdditionalSettings draft={draft} showErrors={showErrors} onChange={update} />
      )}
    >
      {(showErrors) => [
        <DescriptionField
          key="description"
          value={draft.description}
          showErrors={showErrors}
          onChange={(description) => update({ description })}
        />,
        <MirrorSourceField
          key="source"
          sourceId={sourceId}
          showErrors={showErrors}
          onChange={setSourceId}
        />,
        <MirrorTargetField key="target" draft={draft} showErrors={showErrors} onChange={update} />,
      ]}
    </CreateResourceForm>
  );
}
