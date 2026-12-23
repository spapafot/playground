import Box from '@cloudscape-design/components/box';
import Button from '@cloudscape-design/components/button';
import SpaceBetween from '@cloudscape-design/components/space-between';
import type { TableProps } from '@cloudscape-design/components/table';
import { useNavigate } from 'react-router-dom';

import { ResourceTable } from '../../../components/ResourceTable';
import { formatListDate, formatValue } from '../../ec2/ec2-format';
import { ActionDialog } from '../components/ActionDialog';
import { COLUMN_WIDTHS } from '../components/column-widths';
import { ResourceLink } from '../components/network-links';
import { type ResourceAction, ResourceActions } from '../components/ResourceActions';
import { VpcStateIndicator } from '../components/VpcStateIndicator';
import { formatIpAddressType } from '../endpoints/endpoint-format';
import { endpointPaths, VPC_SEARCH_PARAMS } from '../vpc-paths';
import type {
  ConnectionAnswer,
  EndpointConnection,
  EndpointServiceSummary,
} from './endpoint-services-api';
import { useAnswerConnection, useEndpointConnections } from './endpoint-services-queries';

const PENDING_ACCEPTANCE = 'pendingAcceptance';

const COLUMNS: TableProps.ColumnDefinition<EndpointConnection>[] = [
  {
    id: 'endpointId',
    header: 'Endpoint ID',
    minWidth: COLUMN_WIDTHS.id,
    cell: ({ endpointId }) => <ResourceLink paths={endpointPaths} id={endpointId} />,
    sortingField: 'endpointId',
    isRowHeader: true,
  },
  {
    id: 'ownerId',
    header: 'Owner ID',
    minWidth: COLUMN_WIDTHS.accountId,
    cell: ({ ownerId }) => formatValue(ownerId),
  },
  {
    id: 'state',
    header: 'State',
    minWidth: COLUMN_WIDTHS.state,
    cell: ({ state }) => <VpcStateIndicator state={state} />,
    sortingField: 'state',
  },
  {
    id: 'ipAddressType',
    header: 'IP address type',
    cell: ({ ipAddressType }) => formatIpAddressType(ipAddressType),
  },
  {
    id: 'createdAt',
    header: 'Creation time',
    minWidth: COLUMN_WIDTHS.date,
    cell: ({ createdAt }) => formatListDate(createdAt),
    sortingField: 'createdAt',
  },
];

interface AnswerTexts {
  title: string;
  confirmLabel: string;
  consequence: string;
  done: string;
}

const ANSWER_TEXTS: Readonly<Record<ConnectionAnswer, AnswerTexts>> = {
  accept: {
    title: 'Accept endpoint connection request',
    confirmLabel: 'Accept',
    consequence: 'Its VPC can then reach the service.',
    done: 'accepted',
  },
  reject: {
    title: 'Reject endpoint connection request',
    confirmLabel: 'Reject',
    consequence: 'The endpoint cannot be accepted later; its owner needs a new one.',
    done: 'rejected',
  },
};

interface AnswerDialogProps {
  serviceId: string;
  endpointId: string;
  answer: ConnectionAnswer;
  onDismiss: () => void;
}

function AnswerDialog({ serviceId, endpointId, answer, onDismiss }: AnswerDialogProps) {
  const { title, confirmLabel, consequence, done } = ANSWER_TEXTS[answer];
  return (
    <ActionDialog
      title={title}
      confirmLabel={confirmLabel}
      action={useAnswerConnection(serviceId, answer)}
      toInput={() => endpointId}
      successText={`The connection request of ${endpointId} was ${done}.`}
      failureHeader={`Failed to ${answer} the connection request of ${endpointId}`}
      onDismiss={onDismiss}
    >
      <Box>
        {confirmLabel} the connection request of {endpointId}? {consequence}
      </Box>
    </ActionDialog>
  );
}

function answerAction(
  serviceId: string,
  answer: ConnectionAnswer,
): ResourceAction<EndpointConnection> {
  return {
    id: answer,
    text: ANSWER_TEXTS[answer].title,
    getDisabledReason: ({ state }) =>
      state === PENDING_ACCEPTANCE ? undefined : 'The connection does not wait for an answer.',
    renderDialog: ({ endpointId }, close) => (
      <AnswerDialog
        serviceId={serviceId}
        endpointId={endpointId}
        answer={answer}
        onDismiss={close}
      />
    ),
  };
}

/** The "Endpoint connections" tab of an endpoint service. */
export function EndpointConnectionsTab({ service }: { service: EndpointServiceSummary }) {
  const { serviceId, serviceName } = service;
  const navigate = useNavigate();
  const createButton = (
    <Button
      onClick={() =>
        navigate(
          endpointPaths.create({ [VPC_SEARCH_PARAMS.serviceName]: serviceName ?? undefined }),
        )
      }
    >
      Create endpoint
    </Button>
  );
  return (
    <ResourceTable
      title="Endpoint connections"
      variant="container"
      query={useEndpointConnections(serviceId)}
      columnDefinitions={COLUMNS}
      getKey={(connection) => connection.endpointId}
      getName={(connection) => connection.endpointId}
      getSearchTexts={({ endpointId, ownerId, state }) =>
        [endpointId, ownerId, state].filter((text) => text !== null)
      }
      emptyTitle="No endpoint connections"
      emptyDescription="No endpoint connects to this service."
      emptyAction={createButton}
      isSelectable
      renderActions={(selected) => (
        <SpaceBetween direction="horizontal" size="xs">
          <ResourceActions
            resource={selected}
            actions={[answerAction(serviceId, 'accept'), answerAction(serviceId, 'reject')]}
            ariaLabel="Actions for endpoint connections"
          />
          {createButton}
        </SpaceBetween>
      )}
    />
  );
}
