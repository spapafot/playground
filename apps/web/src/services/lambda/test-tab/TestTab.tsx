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
import { useSplitPanel } from '../../../shell/split-panel';
import { getJsonErrorText } from '../../../utils/json';
import { DEFAULT_TEST_EVENT, formatJsonText } from '../lambda-format';
import { useInvokeFunction } from '../lambda-queries';
import type { FunctionDetail, InvocationResult, InvocationType } from '../lambda-types';
import {
  testEventKey,
  useTestEventList,
  type TestEventEntry,
  type TestEventSharing,
} from '../test-event-list';
import { MAX_SAVED_TEST_EVENTS, validateTestEventName } from '../test-events';
import { EVENT_TEMPLATES } from './event-templates';
import { ExecutionResultAlert } from './ExecutionResultAlert';
import { liveTailPanel } from './LiveTail';
import { useDeleteShareableTestEvent, useSaveShareableTestEvent } from './shareable-events-api';
import { needsTenantId, notInvocableReason, validateTenantId } from './test-limits';

type EventAction = 'create' | 'edit';

const NAME_CONSTRAINT =
  'Maximum of 25 characters consisting of letters, numbers, dots, hyphens and underscores.';
const EVENT_JSON_HEIGHT_PX = 280;
const NAME_TAKEN_ERROR = 'An event with this name already exists.';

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
  isDeleting,
  onConfirm,
  onDismiss,
}: {
  eventName: string;
  isDeleting: boolean;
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
            <Button variant="primary" loading={isDeleting} onClick={onConfirm}>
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
  const eventList = useTestEventList(functionName);
  const testEvents = eventList.privateEvents;
  const saveShareable = useSaveShareableTestEvent(functionName);
  const deleteShareable = useDeleteShareableTestEvent(functionName);
  const initialEvent = eventList.selected;
  const [action, setAction] = useState<EventAction>(initialEvent ? 'edit' : 'create');
  const [sharing, setSharing] = useState<TestEventSharing>('private');
  const [invocationType, setInvocationType] = useState<InvocationType>('RequestResponse');
  const [newEventName, setNewEventName] = useState('');
  const [editedKey, setEditedKey] = useState(initialEvent?.key ?? null);
  const [templateId, setTemplateId] = useState(EVENT_TEMPLATES[0]?.id ?? '');
  const [eventJson, setEventJson] = useState(initialEvent?.event ?? DEFAULT_TEST_EVENT);
  const [tenantId, setTenantId] = useState('');
  const [isTenantChecked, setIsTenantChecked] = useState(false);
  const [isNameChecked, setIsNameChecked] = useState(false);
  // Kept apart from the selection, which the refreshed list can drop before the dialog is done
  const [deletingEvent, setDeletingEvent] = useState<TestEventEntry | null>(null);
  const [executed, setExecuted] = useState<ExecutedResult | null>(null);
  const [isLiveTailShown, setIsLiveTailShown] = useState(false);
  const liveTail = useSplitPanel(isLiveTailShown ? liveTailPanel(functionName) : null);
  const jsonError = getJsonErrorText(eventJson);
  // A private and a shareable event with one name would be hard to tell apart in the lists
  const isNameTaken = eventList.events.some((item) => item.name === newEventName);
  const newNameError =
    validateTestEventName(newEventName) ?? (isNameTaken ? NAME_TAKEN_ERROR : undefined);
  const nameError = isNameChecked ? newNameError : undefined;
  const hasTenantField = needsTenantId(functionDetail);
  const tenantError = isTenantChecked ? validateTenantId(tenantId) : undefined;
  const blockedReason = notInvocableReason(functionDetail);
  const editedEvent = eventList.events.find((item) => item.key === editedKey) ?? null;
  const hasSavedEvents = eventList.events.length > 0;

  function openSavedEvent(savedEvent: TestEventEntry | undefined): void {
    setEditedKey(savedEvent?.key ?? null);
    setEventJson(savedEvent?.event ?? DEFAULT_TEST_EVENT);
    if (savedEvent) eventList.selectEvent(savedEvent.key);
  }

  function changeAction(nextAction: EventAction): void {
    setAction(nextAction);
    if (nextAction === 'edit') {
      openSavedEvent(
        eventList.events.find((item) => item.key === editedKey) ?? eventList.events[0],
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

  function storeEvent(entry: TestEventEntry): void {
    const onSaved = () => {
      notify({
        type: 'success',
        content: `The test event "${entry.name}" was successfully saved.`,
      });
      eventList.selectEvent(entry.key);
      setAction('edit');
      setEditedKey(entry.key);
      setNewEventName('');
      setIsNameChecked(false);
      setSharing('private');
    };
    if (entry.sharing === 'private') {
      testEvents.saveEvent({ name: entry.name, event: entry.event });
      onSaved();
      return;
    }
    saveShareable.mutate(
      { name: entry.name, event: entry.event },
      {
        onSuccess: onSaved,
        onError: (error) => reportError(error, 'Failed to save the test event'),
      },
    );
  }

  function save(): void {
    if (jsonError) return;
    if (action === 'edit') {
      if (editedEvent) storeEvent({ ...editedEvent, event: eventJson });
      return;
    }
    setIsNameChecked(true);
    if (newNameError) return;
    if (sharing === 'private' && testEvents.events.length >= MAX_SAVED_TEST_EVENTS) {
      notify({
        type: 'error',
        header: 'Failed to save the test event',
        content: `You can save up to ${MAX_SAVED_TEST_EVENTS} private test events for a function.`,
      });
      return;
    }
    storeEvent({
      name: newEventName,
      event: eventJson,
      sharing,
      key: testEventKey(sharing, newEventName),
    });
  }

  function deleteEvent(deleted: TestEventEntry): void {
    const onDeleted = () => {
      setDeletingEvent(null);
      notify({
        type: 'success',
        content: `The test event "${deleted.name}" was successfully deleted.`,
      });
      if (eventList.selected?.key === deleted.key) eventList.selectEvent(null);
      const remaining = eventList.events.filter((item) => item.key !== deleted.key);
      if (remaining.length === 0) {
        changeAction('create');
        return;
      }
      openSavedEvent(remaining[0]);
    };
    if (deleted.sharing === 'private') {
      testEvents.deleteEvent(deleted.name);
      onDeleted();
      return;
    }
    deleteShareable.mutate(deleted.name, {
      onSuccess: onDeleted,
      onError: (error) => reportError(error, 'Failed to delete the test event'),
    });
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

  const toOption = (item: TestEventEntry) => ({ value: item.key, label: item.name });
  const privateOptions = eventList.events
    .filter((item) => item.sharing === 'private')
    .map(toOption);
  const shareableOptions = eventList.events
    .filter((item) => item.sharing === 'shareable')
    .map(toOption);
  const savedEventOptions = [
    { label: 'Private saved events', options: privateOptions },
    { label: 'Shareable saved events', options: shareableOptions },
  ].filter((group) => group.options.length > 0);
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
                  <Button disabled={!editedEvent} onClick={() => setDeletingEvent(editedEvent)}>
                    Delete
                  </Button>
                )}
                <Button
                  onClick={() => {
                    setIsLiveTailShown(true);
                    liveTail.setOpen(true);
                  }}
                >
                  CloudWatch Logs Live Tail
                </Button>
                <Button loading={saveShareable.isPending} onClick={save}>
                  Save
                </Button>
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
                  [...privateOptions, ...shareableOptions].find(
                    (option) => option.value === editedKey,
                  ) ?? null
                }
                options={savedEventOptions}
                ariaLabel="Event name"
                onChange={({ detail }) =>
                  openSavedEvent(
                    eventList.events.find((item) => item.key === detail.selectedOption.value),
                  )
                }
              />
            </FormField>
          )}
          {action === 'create' && (
            <FormField label="Event sharing settings">
              <SpaceBetween size="xs">
                <RadioGroup
                  value={sharing}
                  ariaLabel="Event sharing settings"
                  items={[
                    {
                      value: 'private',
                      label: 'Private',
                      description: `This event is only available in the Lambda console and to the event creator. You can configure a total of ${MAX_SAVED_TEST_EVENTS}.`,
                    },
                    {
                      value: 'shareable',
                      label: 'Shareable',
                      description:
                        'This event is available to IAM users within the same account who have permissions to access and use shareable events.',
                    },
                  ]}
                  onChange={({ detail }) => setSharing(detail.value as TestEventSharing)}
                />
                <Box variant="small" color="text-body-secondary">
                  Playground keeps private test events in this browser, and shareable ones in
                  EventBridge Schemas, as the console does.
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
          {eventList.shareableError && (
            <Alert type="warning" header="Shareable test events couldn't be loaded">
              {eventList.shareableError.message}
            </Alert>
          )}
          {!hasSavedEvents && action === 'edit' && (
            <Alert type="info">There are no saved test events for this function.</Alert>
          )}
        </SpaceBetween>
      </Container>
      {deletingEvent && (
        <DeleteEventModal
          eventName={deletingEvent.name}
          isDeleting={deleteShareable.isPending}
          onConfirm={() => deleteEvent(deletingEvent)}
          onDismiss={() => setDeletingEvent(null)}
        />
      )}
    </SpaceBetween>
  );
}
