import Button from '@cloudscape-design/components/button';
import FormField from '@cloudscape-design/components/form-field';
import Select from '@cloudscape-design/components/select';
import SpaceBetween from '@cloudscape-design/components/space-between';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { type ResourceQuery, ResourceTable } from '../../../components/ResourceTable';
import { formatDateTime } from '../../../utils/format';
import { CreateEventModal } from './CreateEventModal';
import { formatEventRole } from './memory-contents-format';
import {
  memoryContentsKeys,
  useDeleteEvent,
  useMemoryActors,
  useMemoryEvents,
  useMemorySessions,
} from './memory-contents-queries';
import type { ActorSession, MemoryEvent } from './memory-contents-types';
import './memory-contents.css';

function toOption(id: string) {
  return { value: id, label: id };
}

function EventMessages({ event }: { event: MemoryEvent }) {
  return (
    <SpaceBetween size="xxs">
      {event.parts.map(({ role, text }, index) => (
        <div key={index} className="agentcore-memory-text">
          <b>{formatEventRole(role)}:</b> {text}
        </div>
      ))}
    </SpaceBetween>
  );
}

/** Built without a capture. The service lists events only for one session of one actor. */
export function MemoryEventsTab({ memoryId }: { memoryId: string }) {
  const queryClient = useQueryClient();
  const [chosen, setChosen] = useState<Partial<ActorSession>>({});
  const [isCreating, setIsCreating] = useState(false);
  const [deletingEvent, setDeletingEvent] = useState<MemoryEvent | null>(null);
  const actors = useMemoryActors(memoryId);
  const actor = actors.data?.find(({ id }) => id === chosen.actorId) ?? actors.data?.[0];
  const sessions = useMemorySessions(memoryId, actor?.id);
  const session = sessions.data?.find(({ id }) => id === chosen.sessionId) ?? sessions.data?.[0];
  const shownSession = actor && session ? { actorId: actor.id, sessionId: session.id } : undefined;
  const events = useMemoryEvents(memoryId, shownSession);
  const deleteEvent = useDeleteEvent(memoryId);
  const hasNoEvents = actors.data?.length === 0 || (actor && sessions.data?.length === 0);
  const error = actors.error ?? sessions.error ?? events.error;

  const query: ResourceQuery<MemoryEvent> = {
    data: hasNoEvents ? [] : events.data,
    error,
    isPending: !hasNoEvents && !error && events.isPending,
    isFetching: actors.isFetching || sessions.isFetching || events.isFetching,
    refetch: () => queryClient.invalidateQueries({ queryKey: memoryContentsKeys.events(memoryId) }),
  };
  const createButton = <Button onClick={() => setIsCreating(true)}>Create event</Button>;

  return (
    <SpaceBetween size="l">
      <SpaceBetween direction="horizontal" size="l">
        <FormField label="Actor">
          <Select
            selectedOption={actor ? toOption(actor.id) : null}
            options={(actors.data ?? []).map(({ id }) => toOption(id))}
            disabled={!actor}
            placeholder="No actors"
            filteringType="auto"
            onChange={({ detail }) => setChosen({ actorId: detail.selectedOption.value })}
          />
        </FormField>
        <FormField label="Session">
          <Select
            selectedOption={session ? toOption(session.id) : null}
            options={(sessions.data ?? []).map(({ id, createdAt }) => ({
              ...toOption(id),
              description: formatDateTime(createdAt),
            }))}
            disabled={!session}
            placeholder="No sessions"
            filteringType="auto"
            onChange={({ detail }) =>
              setChosen({ actorId: actor?.id, sessionId: detail.selectedOption.value })
            }
          />
        </FormField>
      </SpaceBetween>
      <ResourceTable
        title="Events"
        variant="container"
        description="Short-term memory: what an actor and the agent said in a session."
        query={query}
        isSelectable
        getKey={({ id }) => id}
        getName={({ id }) => id}
        getSearchTexts={({ id, parts }) => [id, ...parts.map(({ text }) => text)]}
        emptyTitle="No events"
        emptyDescription="Agents write events to a memory while they talk."
        emptyAction={createButton}
        defaultSorting={{ columnId: 'createdAt', isDescending: true }}
        columnDefinitions={[
          {
            id: 'createdAt',
            header: 'Event time',
            cell: ({ createdAt }) => formatDateTime(createdAt),
            sortingField: 'createdAt',
            width: 260,
          },
          {
            id: 'messages',
            header: 'Messages',
            cell: (event) => <EventMessages event={event} />,
            minWidth: 300,
          },
          { id: 'id', header: 'Event ID', cell: ({ id }) => id, isRowHeader: true, width: 280 },
        ]}
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button disabled={!selected} onClick={() => selected && setDeletingEvent(selected)}>
              Delete
            </Button>
            {createButton}
          </SpaceBetween>
        )}
      />
      {isCreating && (
        <CreateEventModal
          memoryId={memoryId}
          session={shownSession}
          onDismiss={() => setIsCreating(false)}
          onCreated={({ actorId, sessionId }) => {
            setChosen({ actorId, sessionId });
            setIsCreating(false);
          }}
        />
      )}
      {deletingEvent && (
        <DeleteResourceModal
          resourceType="event"
          name={deletingEvent.id}
          deletion={deleteEvent}
          variables={deletingEvent}
          onDismiss={() => setDeletingEvent(null)}
        />
      )}
    </SpaceBetween>
  );
}
