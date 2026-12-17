import Alert from '@cloudscape-design/components/alert';
import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import Container from '@cloudscape-design/components/container';
import FormField from '@cloudscape-design/components/form-field';
import Header from '@cloudscape-design/components/header';
import Input from '@cloudscape-design/components/input';
import Modal from '@cloudscape-design/components/modal';
import RadioGroup from '@cloudscape-design/components/radio-group';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import Tiles from '@cloudscape-design/components/tiles';
import { useState } from 'react';

import { InfoLink } from '../../../components/InfoLink';
import { JsonEditor } from '../../../components/JsonEditor';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { getJsonErrorText } from '../../../utils/json';
import { DEFAULT_TEST_EVENT, formatJsonText } from '../lambda-format';
import { useInvokeFunction } from '../lambda-queries';
import type { FunctionDetail, InvocationResult, InvocationType } from '../lambda-types';
import {
  MAX_SAVED_TEST_EVENTS,
  useTestEvents,
  validateTestEventName,
  type SavedTestEvent,
} from '../test-events';
import { EVENT_TEMPLATES } from './event-templates';
import { ExecutionResultAlert } from './ExecutionResultAlert';
import { needsTenantId, notInvocableReason, validateTenantId } from './test-limits';

type EventAction = 'create' | 'edit';

const NAME_CONSTRAINT =
  'Maximum of 25 characters consisting of letters, numbers, dots, hyphens and underscores.';
const EVENT_JSON_HEIGHT_PX = 280;

const INVOCATION_TYPES = [
  {
    value: 'RequestResponse',
    label: 'Synchronous',
    description:
      "Executes the Lambda function and blocks until receiving the function's response, with a maximum timeout of 15 minutes. Returns function output or error details directly to the calling application.",
  },
  {
    value: 'Event',
    label: 'Asynchronous',
    description:
      'Enqueues the Lambda function for execution and returns immediately with a request ID. Function processes independently, with results optionally sent to a configured destination like SQS, SNS, or EventBridge.',
  },
];

interface TestTabProps {
  functionDetail: FunctionDetail;
  /** A published version or alias to invoke instead of $LATEST. */
  qualifier?: string;
}

interface ExecutedResult {
  result: InvocationResult;
  executedAt: string;
}

function DeleteEventModal({
  eventName,
  onConfirm,
  onDismiss,
}: {
  eventName: string;
  onConfirm: () => void;
  onDismiss: () => void;
}) {
  return (
    <Modal
      visible
      header={`Delete test event ${eventName}`}
      closeAriaLabel="Close dialog"
      onDismiss={onDismiss}
      footer={
        <Box float="right">
          <SpaceBetween direction="horizontal" size="xs">
            <Button variant="link" onClick={onDismiss}>
              Cancel
            </Button>
            <Button variant="primary" onClick={onConfirm}>
              Delete
            </Button>
          </SpaceBetween>
        </Box>
      }
    >
      Are you sure you want to delete the test event <b>{eventName}</b>? You can&apos;t undo this
      action.
    </Modal>
  );
}

export function TestTab({ functionDetail, qualifier }: TestTabProps) {
  const { functionName } = functionDetail;
  const { notify } = useNotifications();
  const reportError = useReportError();
  const invokeFunction = useInvokeFunction(functionName);
  const testEvents = useTestEvents(functionName);
  const initialEvent = testEvents.events.find((item) => item.name === testEvents.selectedName);
  const [action, setAction] = useState<EventAction>(initialEvent ? 'edit' : 'create');
  const [invocationType, setInvocationType] = useState<InvocationType>('RequestResponse');
  const [newEventName, setNewEventName] = useState('');
  const [editedEventName, setEditedEventName] = useState(initialEvent?.name ?? null);
  const [templateId, setTemplateId] = useState(EVENT_TEMPLATES[0]?.id ?? '');
  const [eventJson, setEventJson] = useState(initialEvent?.event ?? DEFAULT_TEST_EVENT);
  const [tenantId, setTenantId] = useState('');
  const [isTenantChecked, setIsTenantChecked] = useState(false);
  const [isNameChecked, setIsNameChecked] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [executed, setExecuted] = useState<ExecutedResult | null>(null);
  const jsonError = getJsonErrorText(eventJson);
  const nameError = isNameChecked ? validateTestEventName(newEventName) : undefined;
  const hasTenantField = needsTenantId(functionDetail);
  const tenantError = isTenantChecked ? validateTenantId(tenantId) : undefined;
  const blockedReason = notInvocableReason(functionDetail);
  const hasSavedEvents = testEvents.events.length > 0;

  function openSavedEvent(savedEvent: SavedTestEvent | undefined): void {
    setEditedEventName(savedEvent?.name ?? null);
    setEventJson(savedEvent?.event ?? DEFAULT_TEST_EVENT);
    if (savedEvent) testEvents.selectEvent(savedEvent.name);
  }

  function changeAction(nextAction: EventAction): void {
    setAction(nextAction);
    if (nextAction === 'edit') {
      openSavedEvent(
        testEvents.events.find((item) => item.name === editedEventName) ?? testEvents.events[0],
      );
      return;
    }
    const template = EVENT_TEMPLATES.find((item) => item.id === templateId);
    setEventJson(template?.event ?? DEFAULT_TEST_EVENT);
  }

  function chooseTemplate(nextTemplateId: string): void {
    setTemplateId(nextTemplateId);
    const template = EVENT_TEMPLATES.find((item) => item.id === nextTemplateId);
    if (template) setEventJson(template.event);
  }

  function save(): void {
    if (jsonError) return;
    const name = action === 'create' ? newEventName : editedEventName;
    if (action === 'create') {
      setIsNameChecked(true);
      if (validateTestEventName(newEventName)) return;
      const isNew = !testEvents.events.some((item) => item.name === newEventName);
      if (isNew && testEvents.events.length >= MAX_SAVED_TEST_EVENTS) {
        notify({
          type: 'error',
          header: 'Failed to save the test event',
          content: `You can save up to ${MAX_SAVED_TEST_EVENTS} test events for a function.`,
        });
        return;
      }
    }
    if (!name) return;
    testEvents.saveEvent({ name, event: eventJson });
    notify({ type: 'success', content: `The test event "${name}" was successfully saved.` });
    setAction('edit');
    setEditedEventName(name);
    setNewEventName('');
    setIsNameChecked(false);
  }

  function deleteEditedEvent(): void {
    if (!editedEventName) return;
    const name = editedEventName;
    testEvents.deleteEvent(name);
    setIsDeleteModalOpen(false);
    notify({ type: 'success', content: `The test event "${name}" was successfully deleted.` });
    const remaining = testEvents.events.filter((item) => item.name !== name);
    if (remaining.length === 0) {
      changeAction('create');
      return;
    }
    openSavedEvent(remaining[0]);
  }

  function test(): void {
    setIsTenantChecked(true);
    if (jsonError || (hasTenantField && validateTenantId(tenantId))) return;
    invokeFunction.mutate(
      {
        payload: eventJson,
        invocationType,
        qualifier,
        tenantId: hasTenantField ? tenantId : undefined,
      },
      {
        onSuccess: (result) => setExecuted({ result, executedAt: new Date().toISOString() }),
        onError: (error) => reportError(error, `Failed to invoke the function ${functionName}`),
      },
    );
  }

  const savedEventOptions = testEvents.events.map((item) => ({
    value: item.name,
    label: item.name,
  }));
  const templateOptions = EVENT_TEMPLATES.map((item) => ({ value: item.id, label: item.label }));
  const selectedTemplate = templateOptions.find((option) => option.value === templateId) ?? null;

  return (
    <SpaceBetween size="l">
      {executed && (
        <ExecutionResultAlert
          result={executed.result}
          functionDetail={functionDetail}
          executedAt={executed.executedAt}
          onDismiss={() => setExecuted(null)}
        />
      )}
      <Container
        header={
          <Header
            variant="h2"
            info={<InfoLink topic="Test event" />}
            description={
              action === 'create'
                ? 'To invoke your function without saving an event, configure the JSON event, then choose Test.'
                : 'To invoke your function without saving an event, modify the event, then choose Test. Lambda uses the modified event to invoke your function, but does not overwrite the original event until you choose Save.'
            }
            actions={
              <SpaceBetween direction="horizontal" size="xs">
                {action === 'edit' && (
                  <Button disabled={!editedEventName} onClick={() => setIsDeleteModalOpen(true)}>
                    Delete
                  </Button>
                )}
                <Button onClick={save}>Save</Button>
                <Button
                  variant="primary"
                  loading={invokeFunction.isPending}
                  disabled={blockedReason !== undefined}
                  disabledReason={blockedReason}
                  onClick={test}
                >
                  Test
                </Button>
              </SpaceBetween>
            }
          >
            Test event
          </Header>
        }
      >
        <SpaceBetween size="l">
          <FormField label="Test event action" stretch>
            <Tiles
              value={action}
              columns={2}
              ariaLabel="Test event action"
              items={[
                { value: 'create', label: 'Create new event' },
                { value: 'edit', label: 'Edit saved event', disabled: !hasSavedEvents },
              ]}
              onChange={({ detail }) => changeAction(detail.value as EventAction)}
            />
          </FormField>
          <FormField label="Invocation type">
            <RadioGroup
              value={invocationType}
              items={INVOCATION_TYPES}
              ariaLabel="Invocation type"
              onChange={({ detail }) => setInvocationType(detail.value as InvocationType)}
            />
          </FormField>
          {hasTenantField && (
            <FormField
              label="Tenant ID"
              description="Lambda runs each tenant in its own execution environments."
              errorText={tenantError}
            >
              <Input
                value={tenantId}
                ariaLabel="Tenant ID"
                onChange={({ detail }) => setTenantId(detail.value)}
              />
            </FormField>
          )}
          {action === 'create' ? (
            <FormField
              label="Event name"
              constraintText={nameError ? undefined : NAME_CONSTRAINT}
              errorText={nameError}
            >
              <Input
                value={newEventName}
                placeholder="MyEventName"
                ariaLabel="Event name"
                invalid={nameError !== undefined}
                onChange={({ detail }) => setNewEventName(detail.value)}
              />
            </FormField>
          ) : (
            <FormField label="Event name">
              <Select
                selectedOption={
                  savedEventOptions.find((option) => option.value === editedEventName) ?? null
                }
                options={savedEventOptions}
                ariaLabel="Event name"
                onChange={({ detail }) =>
                  openSavedEvent(
                    testEvents.events.find((item) => item.name === detail.selectedOption.value),
                  )
                }
              />
            </FormField>
          )}
          {action === 'create' && (
            <FormField label="Event sharing settings">
              <SpaceBetween size="xs">
                <RadioGroup
                  value="private"
                  ariaLabel="Event sharing settings"
                  items={[
                    {
                      value: 'private',
                      label: 'Private',
                      description: `This event is only available in the Lambda console and to the event creator. You can configure a total of ${MAX_SAVED_TEST_EVENTS}.`,
                    },
                  ]}
                />
                <Box variant="small" color="text-body-secondary">
                  Playground keeps private test events in this browser.
                </Box>
              </SpaceBetween>
            </FormField>
          )}
          {action === 'create' && (
            <FormField label="Template - optional">
              <Select
                selectedOption={selectedTemplate}
                options={templateOptions}
                filteringType="auto"
                ariaLabel="Template"
                onChange={({ detail }) => chooseTemplate(detail.selectedOption.value ?? '')}
              />
            </FormField>
          )}
          <Container
            header={
              <Header
                variant="h2"
                actions={
                  <Button onClick={() => setEventJson(formatJsonText(eventJson))}>
                    Format JSON
                  </Button>
                }
              >
                Event JSON
              </Header>
            }
          >
            <JsonEditor
              value={eventJson}
              ariaLabel="Event JSON"
              height={EVENT_JSON_HEIGHT_PX}
              onChange={setEventJson}
            />
          </Container>
          {!hasSavedEvents && action === 'edit' && (
            <Alert type="info">There are no saved test events for this function.</Alert>
          )}
        </SpaceBetween>
      </Container>
      {isDeleteModalOpen && editedEventName && (
        <DeleteEventModal
          eventName={editedEventName}
          onConfirm={deleteEditedEvent}
          onDismiss={() => setIsDeleteModalOpen(false)}
        />
      )}
    </SpaceBetween>
  );
}
