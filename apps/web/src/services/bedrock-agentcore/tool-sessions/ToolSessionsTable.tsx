import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { type ReactNode, useState } from 'react';

import { ResourceTable } from '../../../components/ResourceTable';
import { EMPTY_VALUE } from '../../../config';
import { useNotifications, useReportError } from '../../../shell/notifications';
import { formatDateTime } from '../../../utils/format';
import { StatusCell } from '../tools/components/StatusCell';
import { sentenceCase } from '../tools/tools-format';
import { isRunning } from './session-status';
import { StartSessionModal } from './StartSessionModal';
import { useStopSession, useToolSessions } from './tool-sessions-queries';
import type { SessionTool, ToolSession } from './tool-sessions-types';

interface ToolSessionsTableProps {
  tool: SessionTool;
  toolId: string;
  description: string;
  /** The session ID as text or as a link to the page of the session. */
  renderId: (session: ToolSession) => ReactNode;
  onStarted?: (sessionId: string) => void;
}

function columnDefinitions(
  renderId: ToolSessionsTableProps['renderId'],
): TableProps.ColumnDefinition<ToolSession>[] {
  return [
    {
      id: 'id',
      header: 'Session ID',
      cell: renderId,
      sortingField: 'id',
      isRowHeader: true,
      minWidth: 260,
    },
    {
      id: 'name',
      header: 'Name',
      cell: ({ name }) => name ?? EMPTY_VALUE,
      sortingField: 'name',
    },
    {
      id: 'status',
      header: 'Status',
      cell: ({ status }) => <StatusCell status={status} />,
      sortingField: 'status',
    },
    {
      id: 'created',
      header: 'Created',
      cell: ({ createdAt }) => formatDateTime(createdAt),
      sortingField: 'createdAt',
    },
  ];
}

/** Built without a capture: the running and the ended sessions of a tool, the newest first. */
export function ToolSessionsTable({
  tool,
  toolId,
  description,
  renderId,
  onStarted,
}: ToolSessionsTableProps) {
  const { notify } = useNotifications();
  const reportError = useReportError();
  const query = useToolSessions(tool, toolId);
  const stopSession = useStopSession(tool, toolId);
  const [isStarting, setIsStarting] = useState(false);

  function stop({ id }: ToolSession): void {
    stopSession.mutate(id, {
      onSuccess: () => notify({ type: 'success', content: `Session ${id} was stopped.` }),
      onError: (error) => reportError(error, `Failed to stop session ${id}`),
    });
  }

  return (
    <>
      <ResourceTable
        title="Sessions"
        variant="container"
        description={description}
        query={query}
        columnDefinitions={columnDefinitions(renderId)}
        defaultSorting={{ columnId: 'created', isDescending: true }}
        getKey={({ id }) => id}
        getName={({ id }) => id}
        getSearchTexts={({ id, name, status }) => [id, name ?? '', sentenceCase(status ?? '')]}
        emptyTitle="No sessions"
        emptyDescription="No sessions to display."
        emptyAction={<Button onClick={() => setIsStarting(true)}>Start session</Button>}
        isSelectable
        renderActions={(selected) => (
          <SpaceBetween direction="horizontal" size="xs">
            <Button
              disabled={!selected || !isRunning(selected)}
              disabledReason={selected ? 'The session has ended.' : 'Select a session first.'}
              loading={stopSession.isPending}
              onClick={() => selected && stop(selected)}
            >
              Stop
            </Button>
            <Button variant="primary" onClick={() => setIsStarting(true)}>
              Start session
            </Button>
          </SpaceBetween>
        )}
      />
      {isStarting && (
        <StartSessionModal
          tool={tool}
          toolId={toolId}
          onDismiss={() => setIsStarting(false)}
          onStarted={(sessionId) => {
            setIsStarting(false);
            onStarted?.(sessionId);
          }}
        />
      )}
    </>
  );
}
