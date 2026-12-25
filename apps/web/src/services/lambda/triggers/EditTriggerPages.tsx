import Alert from '@cloudscape-design/components/alert';
import Container from '@cloudscape-design/components/container';
import Form from '@cloudscape-design/components/form';
import Header from '@cloudscape-design/components/header';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';

import { useLoadedState } from '../../../api/use-loaded-state';
import { ChangedElsewhereAlert } from '../../../components/ChangedElsewhereAlert';
import { FormActions } from '../../../components/FormActions';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { FormQueryState } from '../components/QueryState';
import { ResourceLink } from '../components/ResourceLink';
import { lambdaPaths } from '../lambda-paths';
import { useQualifierParam } from '../qualifier-param';
import type { EventSourceMapping } from '../lambda-types';
import { resourceName } from '../resource-links';
import { PollerFields } from './PollerFields';
import {
  hasErrors,
  POLLER_CAPABILITIES,
  type PollerDraft,
  pollerSourceOf,
  toPollerChanges,
  toPollerDraft,
  validatePoller,
} from './poller-form';
import { mappingKey, useEventSourceMapping, useUpdateEventSourceMapping } from './triggers-api';

interface EditMappingFormProps {
  mapping: EventSourceMapping;
  title: string;
  backPath: string;
}

function describeProvisionedMode({ provisionedPollers }: EventSourceMapping): string {
  return provisionedPollers
    ? `It has ${provisionedPollers.minimum} to ${provisionedPollers.maximum} event pollers now.`
    : 'It is off now.';
}

function EditMappingForm({ mapping, title, backPath }: EditMappingFormProps) {
  const navigate = useNavigate();
  const { notify } = useNotifications();
  const reportError = useReportError();
  const updateMapping = useUpdateEventSourceMapping(mapping.uuid);
  const {
    state: stored,
    hasChanged,
    reloadAfter,
  } = useLoadedState(mappingKey(mapping.uuid), mapping);
  const [draft, setDraft] = useState<PollerDraft>(() => toPollerDraft(mapping));
  const [isSubmitted, setIsSubmitted] = useState(false);
  const source = pollerSourceOf(mapping.eventSourceArn);

  if (!source) {
    return (
      <Alert type="warning" header="This trigger can't be edited">
        Playground doesn't know the settings of this event source.
      </Alert>
    );
  }
  const capabilities = POLLER_CAPABILITIES[source];
  const errors = validatePoller(draft, capabilities);
  const name = resourceName(mapping.eventSourceArn ?? '');

  function submit(event: FormEvent): void {
    event.preventDefault();
    setIsSubmitted(true);
    if (hasErrors(errors)) return;
    const changes = toPollerChanges(mapping, draft, capabilities, stored);
    if (Object.keys(changes).length === 0) {
      navigate(backPath);
      return;
    }
    updateMapping.mutate(changes, {
      onSuccess: () => {
        notify({ type: 'success', content: `The trigger ${name} was successfully updated.` });
        navigate(backPath);
      },
      onError: (error) => {
        if (!reloadAfter(error)) reportError(error, 'Failed to update the trigger');
      },
    });
  }

  return (
    <form noValidate onSubmit={submit}>
      <Form
        header={<Header variant="h1">{title}</Header>}
        actions={
          <FormActions
            submitLabel="Save"
            isSubmitting={updateMapping.isPending}
            onCancel={() => navigate(backPath)}
          />
        }
      >
        <SpaceBetween size="l">
          <Container header={<Header variant="h2">Trigger configuration</Header>}>
            <SpaceBetween size="l">
              <ResourceLink arn={mapping.eventSourceArn ?? ''} />
              <PollerFields
                capabilities={capabilities}
                draft={draft}
                errors={isSubmitted ? errors : {}}
                onChange={(changes) => setDraft((current) => ({ ...current, ...changes }))}
              />
            </SpaceBetween>
          </Container>
          {hasChanged && (
            <ChangedElsewhereAlert setting="The provisioned mode of this trigger">
              {describeProvisionedMode(stored)} Saving again replaces that with yours.
            </ChangedElsewhereAlert>
          )}
        </SpaceBetween>
      </Form>
    </form>
  );
}

/** "Edit trigger" from the Triggers tab of a function. */
export function EditTriggerPage() {
  const { name: functionName = '', uuid = '' } = useParams();
  const qualifier = useQualifierParam();
  const query = useEventSourceMapping(uuid);
  return (
    <FormQueryState query={query} resourceLabel="trigger">
      {(mapping) => (
        <EditMappingForm
          mapping={mapping}
          title="Edit trigger"
          backPath={lambdaPaths.configuration(functionName, 'triggers', qualifier)}
        />
      )}
    </FormQueryState>
  );
}

/** The same form from the Event source mappings pages. */
export function EditEventSourceMappingPage() {
  const { uuid = '' } = useParams();
  const query = useEventSourceMapping(uuid);
  return (
    <FormQueryState
      query={query}
      resourceLabel="event source mapping"
      notFound={{
        name: uuid,
        backHref: lambdaPaths.eventSourceMappings,
        backText: 'Go to Event source mappings',
      }}
    >
      {(mapping) => (
        <EditMappingForm
          mapping={mapping}
          title="Edit event source mapping"
          backPath={lambdaPaths.eventSourceMapping(uuid)}
        />
      )}
    </FormQueryState>
  );
}
