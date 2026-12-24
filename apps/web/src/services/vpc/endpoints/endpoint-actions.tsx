import { useNavigate } from 'react-router-dom';

import { DeleteResourceModal } from '../../../components/DeleteResourceModal';
import { manageTagsAction, type ResourceAction } from '../components/ResourceActions';
import { endpointPaths } from '../vpc-paths';
import { isEndpointGone } from './endpoint-format';
import {
  ENDPOINT_GONE_REASON,
  type EndpointPage,
  getPageBlocker,
  MANAGE_POLICY,
  MANAGE_ROUTE_TABLES,
  MANAGE_SECURITY_GROUPS,
  MANAGE_SUBNETS,
} from './endpoint-pages';
import type { EndpointSummary, EndpointType } from './endpoints-api';
import { useDeleteEndpoint } from './endpoints-queries';
import { PreserveClientIpModal, PrivateDnsModal } from './EndpointSettingModal';

const MANAGE_PAGES = [MANAGE_SUBNETS, MANAGE_ROUTE_TABLES, MANAGE_SECURITY_GROUPS, MANAGE_POLICY];

interface DeleteEndpointModalProps {
  endpoint: EndpointSummary;
  onDismiss: () => void;
  onDeleted?: () => void;
}

function DeleteEndpointModal({ endpoint, onDismiss, onDeleted }: DeleteEndpointModalProps) {
  const deletion = useDeleteEndpoint();
  return (
    <DeleteResourceModal
      resourceType="endpoint"
      name={endpoint.endpointId}
      deletion={deletion}
      variables={endpoint.endpointId}
      onDismiss={onDismiss}
      onDeleted={onDeleted}
    >
      {endpoint.endpointType === 'Gateway'
        ? 'Its routes are removed from the route tables.'
        : 'Connections through the endpoint stop working.'}
    </DeleteResourceModal>
  );
}

function getGoneReason(endpoint: EndpointSummary): string | undefined {
  return isEndpointGone(endpoint) ? ENDPOINT_GONE_REASON : undefined;
}

function requireType(type: EndpointType, reason: string) {
  return (endpoint: EndpointSummary) =>
    endpoint.endpointType === type ? getGoneReason(endpoint) : reason;
}

/** The Actions menu of the endpoints list and details, in the console's order. */
export function useEndpointActions(
  onDeleted?: () => void,
): ReadonlyArray<ResourceAction<EndpointSummary>> {
  const navigate = useNavigate();
  const toPageAction = (page: EndpointPage): ResourceAction<EndpointSummary> => ({
    id: page.segment,
    text: page.title,
    getDisabledReason: (endpoint) => getPageBlocker(page, endpoint),
    onSelect: ({ endpointId }) => navigate(endpointPaths.subpage(endpointId, page.segment)),
  });
  return [
    ...MANAGE_PAGES.map(toPageAction),
    {
      id: 'private-dns',
      text: 'Modify private DNS name',
      getDisabledReason: requireType(
        'Interface',
        'Only interface endpoints have private DNS names.',
      ),
      renderDialog: (endpoint, close) => <PrivateDnsModal endpoint={endpoint} onDismiss={close} />,
    },
    {
      id: 'preserve-client-ip',
      text: 'Modify client IP preservation',
      getDisabledReason: requireType(
        'InstanceConnect',
        'Only EC2 Instance Connect Endpoints preserve client IP addresses.',
      ),
      renderDialog: (endpoint, close) => (
        <PreserveClientIpModal endpoint={endpoint} onDismiss={close} />
      ),
    },
    manageTagsAction((endpoint) => endpoint.endpointId, ['endpoints', 'vpcs']),
    {
      id: 'delete',
      text: 'Delete VPC endpoint',
      getDisabledReason: getGoneReason,
      renderDialog: (endpoint, close) => (
        <DeleteEndpointModal endpoint={endpoint} onDismiss={close} onDeleted={onDeleted} />
      ),
    },
  ];
}
