import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../test/test-utils';
import {
  CONTROL_ID,
  CONTROLS_API,
  createEncryptionControl,
} from './encryption-controls/encryption-control-test-data';
import {
  endpointService,
  FREE_NLB_ARN,
  LOAD_BALANCERS,
  SERVICE_ID,
  SERVICES_API,
} from './endpoint-services/endpoint-service-test-data';
import {
  createEndpoint,
  createGatewayEndpoint,
  ENDPOINT_ID,
  ENDPOINTS_API,
  FULL_ACCESS_POLICY,
  LOOKUP_MOCKS,
} from './endpoints/endpoint-test-data';
import {
  ROUTE_TABLES_API,
  routeTable,
  route,
  TABLE_ID,
  TARGETS,
} from './route-tables/route-table-test-data';
import { LIST_ID, prefixList } from './prefix-lists/prefix-list-test-data';
import { createSubnet, SUBNET_ID, SUBNETS_API } from './subnets/subnet-test-data';
import {
  FILTER_ID,
  FILTERS_API,
  mirrorFilter,
  mirrorSession,
  mirrorTarget,
  SESSION_ID,
  SESSIONS_API,
  TARGETS_API,
} from './traffic-mirror-sessions/traffic-mirror-test-data';
import {
  ATTACHMENT_ID,
  attachmentDetail,
  ATTACHMENTS_API,
  TRANSIT_GATEWAY_ID,
  transitGateway,
  TRANSIT_GATEWAYS_API,
} from './transit-gateways/transit-gateway-test-data';
import { vpcPaths } from './vpc-paths';
import { createVpcDetail, VPC_ID, vpcApi } from './vpcs/vpc-test-data';
import {
  CONNECTION_API,
  CONNECTION_ID,
  FIRST_TUNNEL_ADDRESS,
  vpnConnection,
} from './vpn-connections/vpn-connection-test-data';

const TABLE_API = `${ROUTE_TABLES_API}/${TABLE_ID}`;
const ENDPOINT_API = `${ENDPOINTS_API}/${ENDPOINT_ID}`;
const PREFIX_LIST_API = `/api/vpc/managed-prefix-lists/${LIST_ID}`;
const MIRROR_RULE = {
  ruleId: 'tmfr-0aaa',
  ruleNumber: 100,
  ruleAction: 'accept' as const,
  protocol: 6,
  sourcePortRange: null,
  destinationPortRange: { from: 443, to: 443 },
  sourceCidrBlock: '0.0.0.0/0',
  destinationCidrBlock: '0.0.0.0/0',
  description: null,
};

interface EditCase {
  name: string;
  path: string;
  /** The resource that the page is filled from. */
  api: string;
  /** What the API answers while the page opens. */
  opened: object;
  /** What it answers after someone else changed the resource. */
  later: object;
  otherMocks?: Parameters<typeof mockApi>[0];
  /** Opens the dialog of the edit, when it isn't a page. */
  open?: (user: UserEvent) => Promise<void>;
  saveLabel: string;
  method: 'PATCH' | 'PUT';
  saveApi: string;
}

interface ChangeCase extends EditCase {
  change: (user: UserEvent) => Promise<void>;
  sent: object;
}

const clickCheckbox = (name: string | RegExp) => (user: UserEvent) =>
  user.click(screen.getByRole('checkbox', { name }));

const typeText = (name: string | RegExp, text: string) => async (user: UserEvent) => {
  const input = screen.getByRole('textbox', { name });
  await user.clear(input);
  await user.type(input, text);
};

const openAction = (row: string, menu: string, action: string) => async (user: UserEvent) => {
  await user.click(await screen.findByRole('radio', { name: `Select ${row}` }));
  await user.click(screen.getByRole('button', { name: menu }));
  await user.click(screen.getByRole('menuitem', { name: action }));
  await screen.findByRole('dialog');
};

const CHANGES: ChangeCase[] = [
  {
    name: 'Edit VPC settings',
    path: vpcPaths.editVpcSettings(VPC_ID),
    api: vpcApi(VPC_ID),
    opened: { vpc: createVpcDetail() },
    later: { vpc: createVpcDetail({ dnsHostnames: true, dhcpOptionsId: 'dopt-0new' }) },
    change: clickCheckbox('Enable Network Address Usage metrics'),
    saveLabel: 'Save',
    method: 'PATCH',
    saveApi: vpcApi(VPC_ID, '/settings'),
    sent: { networkAddressUsageMetrics: true },
  },
  {
    name: 'Edit subnet settings',
    path: vpcPaths.editSubnetSettings(SUBNET_ID),
    api: `${SUBNETS_API}/${SUBNET_ID}`,
    opened: { subnet: createSubnet() },
    later: { subnet: createSubnet({ mapPublicIpOnLaunch: true, hostnameType: 'resource-name' }) },
    change: clickCheckbox('Enable resource name DNS A record on launch'),
    saveLabel: 'Save',
    method: 'PATCH',
    saveApi: `${SUBNETS_API}/${SUBNET_ID}/settings`,
    sent: { enableResourceNameDnsARecord: true },
  },
  {
    name: 'Modify prefix list',
    path: `/vpc/managed-prefix-lists/${LIST_ID}/modify`,
    api: PREFIX_LIST_API,
    opened: { prefixList: prefixList() },
    later: { prefixList: prefixList({ version: 3 }) },
    otherMocks: { [`${PREFIX_LIST_API}/entries`]: { body: { version: 1, entries: [] } } },
    change: typeText(/^Prefix list name/, 'branches'),
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: PREFIX_LIST_API,
    sent: { name: 'branches' },
  },
  {
    name: 'Modify encryption control',
    path: `/vpc/vpcs/encryption-controls/${CONTROL_ID}/modify`,
    api: `${CONTROLS_API}/${CONTROL_ID}`,
    opened: { encryptionControl: createEncryptionControl({ mode: 'enforce' }) },
    later: { encryptionControl: createEncryptionControl({ mode: 'monitor' }, ['lambda']) },
    otherMocks: {
      [`${CONTROLS_API}/${CONTROL_ID}/blocking-resources`]: { body: { blockingResources: [] } },
    },
    change: clickCheckbox(/NAT gateway/),
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${CONTROLS_API}/${CONTROL_ID}`,
    sent: { exclusions: { add: ['nat-gateway'], remove: [] } },
  },
  {
    name: 'Modify VPN connection options',
    path: `/vpc/vpn-connections/${CONNECTION_ID}/modify-options`,
    api: CONNECTION_API,
    opened: { vpnConnection: vpnConnection() },
    later: { vpnConnection: vpnConnection({ localNetworkCidr: '192.168.0.0/16' }) },
    change: typeText(/^Remote IPv4 network CIDR/, '10.0.0.0/8'),
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${CONNECTION_API}/options`,
    sent: { remoteNetworkCidr: '10.0.0.0/8' },
  },
  {
    name: 'Modify transit gateway',
    path: `/vpc/transit-gateways/${TRANSIT_GATEWAY_ID}/modify`,
    api: `${TRANSIT_GATEWAYS_API}/${TRANSIT_GATEWAY_ID}`,
    opened: { transitGateway: transitGateway() },
    later: {
      transitGateway: transitGateway({
        amazonSideAsn: 64900,
        description: 'Changed elsewhere',
        cidrBlocks: ['10.98.0.0/24'],
        encryptionState: 'enabled',
      }),
    },
    change: clickCheckbox(/^DNS support/),
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${TRANSIT_GATEWAYS_API}/${TRANSIT_GATEWAY_ID}`,
    sent: { dnsSupport: false },
  },
  {
    name: 'Modify transit gateway attachment',
    path: `/vpc/transit-gateway-attachments/${ATTACHMENT_ID}/modify`,
    api: `${ATTACHMENTS_API}/${ATTACHMENT_ID}`,
    opened: { transitGatewayAttachment: attachmentDetail() },
    later: {
      transitGatewayAttachment: attachmentDetail({
        vpcSettings: {
          subnetIds: ['subnet-0app', 'subnet-0new'],
          dnsSupport: true,
          securityGroupReferencing: true,
          ipv6Support: false,
          applianceModeSupport: false,
        },
      }),
    },
    change: clickCheckbox(/^DNS support/),
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${ATTACHMENTS_API}/${ATTACHMENT_ID}`,
    sent: { dnsSupport: false },
  },
  {
    name: 'Modify traffic mirror session',
    path: `/vpc/traffic-mirror-sessions/${SESSION_ID}/modify`,
    api: `${SESSIONS_API}/${SESSION_ID}`,
    opened: { trafficMirrorSession: mirrorSession() },
    later: {
      trafficMirrorSession: mirrorSession({ packetLength: 200, description: 'Changed elsewhere' }),
    },
    otherMocks: {
      [TARGETS_API]: { body: { trafficMirrorTargets: [mirrorTarget()] } },
      [FILTERS_API]: { body: { trafficMirrorFilters: [mirrorFilter()] } },
    },
    change: typeText('Session number', '3'),
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${SESSIONS_API}/${SESSION_ID}`,
    sent: { sessionNumber: 3 },
  },
  {
    name: 'Modify rule of a traffic mirror filter',
    path: `/vpc/traffic-mirror-filters/${FILTER_ID}`,
    api: `${FILTERS_API}/${FILTER_ID}`,
    opened: { trafficMirrorFilter: mirrorFilter({ inboundRules: [MIRROR_RULE] }) },
    later: {
      trafficMirrorFilter: mirrorFilter({
        inboundRules: [{ ...MIRROR_RULE, ruleAction: 'reject', sourceCidrBlock: '10.0.0.0/8' }],
      }),
    },
    open: openAction('rule 100', 'Actions for inbound rules', 'Modify rule'),
    change: typeText(/^Description/, 'web'),
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${FILTERS_API}/${FILTER_ID}/rules/${MIRROR_RULE.ruleId}`,
    sent: { description: 'web' },
  },
];

/** Edits of one setting: saved unchanged, they must not write the old value back. */
const SINGLE_SETTINGS: EditCase[] = [
  {
    name: 'Edit network ACL association',
    path: vpcPaths.editSubnetNetworkAcl(SUBNET_ID),
    api: `${SUBNETS_API}/${SUBNET_ID}`,
    opened: { subnet: createSubnet() },
    later: { subnet: createSubnet({ networkAclId: 'acl-0new' }) },
    otherMocks: { '/api/vpc/network-acls?vpcId=vpc-0app': { body: { networkAcls: [] } } },
    saveLabel: 'Save',
    method: 'PUT',
    saveApi: `${SUBNETS_API}/${SUBNET_ID}/network-acl`,
  },
  {
    name: 'Edit route table association',
    path: vpcPaths.editSubnetRouteTable(SUBNET_ID),
    api: `${SUBNETS_API}/${SUBNET_ID}`,
    opened: { subnet: createSubnet() },
    later: { subnet: createSubnet({ routeTableId: 'rtb-0new' }) },
    otherMocks: { '/api/vpc/route-tables?vpcId=vpc-0app': { body: { routeTables: [] } } },
    saveLabel: 'Save',
    method: 'PUT',
    saveApi: `${SUBNETS_API}/${SUBNET_ID}/route-table`,
  },
  {
    name: 'Modify VPN tunnel options',
    path: `/vpc/vpn-connections/${CONNECTION_ID}/modify-tunnel-options`,
    api: CONNECTION_API,
    opened: { vpnConnection: vpnConnection() },
    later: {
      vpnConnection: vpnConnection({
        tunnels: vpnConnection().tunnels.map((tunnel) => ({ ...tunnel, startupAction: 'start' })),
      }),
    },
    open: async (user) => {
      await user.click(
        await screen.findByRole('button', { name: /^VPN tunnel outside IP address/ }),
      );
      await user.click(await screen.findByRole('option', { name: /\(tunnel 1\)/ }));
    },
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${CONNECTION_API}/tunnels/${FIRST_TUNNEL_ADDRESS}`,
  },
  {
    name: 'Manage policy',
    path: `/vpc/endpoints/${ENDPOINT_ID}/manage-policy`,
    api: `${ENDPOINTS_API}/${ENDPOINT_ID}`,
    opened: { endpoint: createEndpoint({ policyDocument: FULL_ACCESS_POLICY }) },
    later: { endpoint: createEndpoint({ policyDocument: '{"Statement":[]}' }) },
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${ENDPOINTS_API}/${ENDPOINT_ID}`,
  },
  {
    name: 'Modify endpoint acceptance setting',
    path: '/vpc/endpoint-services',
    api: SERVICES_API,
    opened: { endpointServices: [endpointService()] },
    later: { endpointServices: [endpointService({ acceptanceRequired: false })] },
    open: openAction(SERVICE_ID, 'Actions', 'Modify endpoint acceptance setting'),
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${SERVICES_API}/${SERVICE_ID}`,
  },
  {
    name: 'Resize prefix list',
    path: '/vpc/managed-prefix-lists',
    api: '/api/vpc/managed-prefix-lists',
    opened: { prefixLists: [prefixList({ maxEntries: 10 })] },
    later: { prefixLists: [prefixList({ maxEntries: 40 })] },
    otherMocks: { [`${PREFIX_LIST_API}/entries`]: { body: { version: 1, entries: [] } } },
    open: openAction(LIST_ID, 'Actions', 'Resize prefix list'),
    saveLabel: 'Resize',
    method: 'PUT',
    saveApi: `${PREFIX_LIST_API}/max-entries`,
  },
];

/** Edits of a list: saved unchanged, they must not send an edit that adds and removes nothing. */
const LISTS: EditCase[] = [
  {
    name: 'Edit routes',
    path: vpcPaths.editRoutes(TABLE_ID),
    api: TABLE_API,
    opened: { routeTable: routeTable() },
    later: { routeTable: routeTable({ routes: [route()] }) },
    otherMocks: {
      [`${TABLE_API}/targets`]: { body: { targets: TARGETS } },
      '/api/vpc/managed-prefix-lists': { body: { prefixLists: [] } },
    },
    saveLabel: 'Save changes',
    method: 'PUT',
    saveApi: `${TABLE_API}/routes`,
  },
  {
    name: 'Edit subnet associations',
    path: vpcPaths.editSubnetAssociations(TABLE_ID),
    api: TABLE_API,
    opened: { routeTable: routeTable() },
    later: { routeTable: routeTable({ subnetAssociations: [] }) },
    otherMocks: {
      [`${SUBNETS_API}?vpcId=vpc-0app`]: { body: { subnets: [createSubnet()] } },
    },
    saveLabel: 'Save associations',
    method: 'PUT',
    saveApi: `${TABLE_API}/subnet-associations`,
  },
  {
    name: 'Edit edge associations',
    path: vpcPaths.editEdgeAssociations(TABLE_ID),
    api: TABLE_API,
    opened: { routeTable: routeTable() },
    later: { routeTable: routeTable({ routes: [route()] }) },
    otherMocks: {
      [ROUTE_TABLES_API]: { body: { routeTables: [routeTable()] } },
      [`${TABLE_API}/targets`]: { body: { targets: TARGETS } },
    },
    saveLabel: 'Save changes',
    method: 'PUT',
    saveApi: `${TABLE_API}/edge-associations`,
  },
  {
    name: 'Edit route propagation',
    path: vpcPaths.editRoutePropagation(TABLE_ID),
    api: TABLE_API,
    opened: { routeTable: routeTable({ propagatingGatewayIds: ['vgw-0a'] }) },
    later: { routeTable: routeTable({ propagatingGatewayIds: [] }) },
    otherMocks: {
      '/api/vpc/virtual-private-gateways': { body: { virtualPrivateGateways: [] } },
    },
    saveLabel: 'Save changes',
    method: 'PUT',
    saveApi: `${TABLE_API}/route-propagation`,
  },
  {
    name: 'Edit static routes',
    path: `/vpc/vpn-connections/${CONNECTION_ID}/edit-static-routes`,
    api: CONNECTION_API,
    opened: { vpnConnection: vpnConnection() },
    later: { vpnConnection: vpnConnection({ staticRoutes: [] }) },
    saveLabel: 'Save changes',
    method: 'PUT',
    saveApi: `${CONNECTION_API}/static-routes`,
  },
  {
    name: 'Manage route tables',
    path: `/vpc/endpoints/${ENDPOINT_ID}/manage-route-tables`,
    api: ENDPOINT_API,
    opened: { endpoint: createGatewayEndpoint({ endpointId: ENDPOINT_ID }) },
    later: { endpoint: createGatewayEndpoint({ endpointId: ENDPOINT_ID, routeTableIds: [] }) },
    otherMocks: LOOKUP_MOCKS,
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: ENDPOINT_API,
  },
  {
    name: 'Manage subnets',
    path: `/vpc/endpoints/${ENDPOINT_ID}/manage-subnets`,
    api: ENDPOINT_API,
    opened: { endpoint: createEndpoint() },
    later: { endpoint: createEndpoint({ subnetIds: [] }) },
    otherMocks: LOOKUP_MOCKS,
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: ENDPOINT_API,
  },
  {
    name: 'Manage security groups',
    path: `/vpc/endpoints/${ENDPOINT_ID}/manage-security-groups`,
    api: ENDPOINT_API,
    opened: { endpoint: createEndpoint() },
    later: { endpoint: createEndpoint({ securityGroupIds: [] }) },
    otherMocks: LOOKUP_MOCKS,
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: ENDPOINT_API,
  },
  {
    name: 'Associate or disassociate load balancers',
    path: `/vpc/endpoint-services/${SERVICE_ID}/load-balancers`,
    api: `${SERVICES_API}/${SERVICE_ID}`,
    opened: { endpointService: endpointService() },
    later: { endpointService: endpointService({ loadBalancerArns: [FREE_NLB_ARN] }) },
    otherMocks: { [`${SERVICES_API}/load-balancers`]: { body: { loadBalancers: LOAD_BALANCERS } } },
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${SERVICES_API}/${SERVICE_ID}`,
  },
  {
    name: 'Modify supported IP address types',
    path: '/vpc/endpoint-services',
    api: SERVICES_API,
    opened: { endpointServices: [endpointService()] },
    later: { endpointServices: [endpointService({ supportedIpAddressTypes: ['ipv4', 'ipv6'] })] },
    otherMocks: { [`${SERVICES_API}/load-balancers`]: { body: { loadBalancers: LOAD_BALANCERS } } },
    open: openAction(SERVICE_ID, 'Actions', 'Modify supported IP address types'),
    saveLabel: 'Save changes',
    method: 'PATCH',
    saveApi: `${SERVICES_API}/${SERVICE_ID}`,
  },
];

const getScope = (editCase: EditCase) =>
  editCase.open && screen.queryByRole('dialog') ? within(screen.getByRole('dialog')) : screen;

/** Opens the edit, then loads its resource again with the changes that someone else made. */
async function openThenReload(user: UserEvent, editCase: EditCase) {
  let body = editCase.opened;
  const fetchMock = mockApi({
    ...editCase.otherMocks,
    [editCase.api]: () => ({ body }),
    [`${editCase.method} ${editCase.saveApi}`]: { status: 204 },
  });
  renderApp(editCase.path);
  await editCase.open?.(user);
  await screen.findByRole('button', { name: editCase.saveLabel });
  const loads = () => getRequestBodies(fetchMock, 'GET', editCase.api).length;
  const loadsBefore = loads();
  body = editCase.later;
  await act(async () => {
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
    await waitFor(() => expect(loads()).toBeGreaterThan(loadsBefore));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return fetchMock;
}

describe('edits of a resource that someone else changed after the page opened', () => {
  it.each(CHANGES)('should send only what the user changed: $name', async (editCase) => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = await openThenReload(user, editCase);

    // Act
    await editCase.change(user);
    await user.click(getScope(editCase).getByRole('button', { name: editCase.saveLabel }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, editCase.method, editCase.saveApi)).toEqual([
        editCase.sent,
      ]),
    );
  });

  it.each<EditCase>([...CHANGES, ...SINGLE_SETTINGS, ...LISTS])(
    'should close without a request or message when the user changed nothing: $name',
    async (editCase) => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = await openThenReload(user, editCase);

      // Act
      await user.click(getScope(editCase).getByRole('button', { name: editCase.saveLabel }));

      // Assert
      await waitFor(() =>
        expect(screen.queryByRole('button', { name: editCase.saveLabel })).not.toBeInTheDocument(),
      );
      expect(getRequestBodies(fetchMock, editCase.method, editCase.saveApi)).toEqual([]);
      expect(screen.queryByRole('button', { name: 'Dismiss notification' })).toBeNull();
    },
  );
});
