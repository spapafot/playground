import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import {
  createInstanceType,
  instancesApiUrls,
  instanceTypesBody,
} from '../instances/instances-test-data';
import type { InstanceTypeLaunchSupport } from '../shared/ec2-shared-types';
import type { NetworkInterfaceSummary } from './network-interface-types';
import { createAttachment, createNetworkInterface } from './network-interfaces-test-data';

const API = '/api/ec2/network-interfaces';
const ENI_ID = 'eni-0000000000000000a';
const INSTANCE_ID = 'i-0000000000000000a';
const INSTANCE_TYPE = 'c6i.8xlarge';

const ENA_SUPPORT: Partial<InstanceTypeLaunchSupport> = {
  enaExpress: true,
  enaQueues: { default: 8, maximum: 32 },
};

interface PageSetup {
  networkInterface?: Partial<NetworkInterfaceSummary>;
  instanceState?: string;
  support?: Partial<InstanceTypeLaunchSupport>;
  patch?: { status: number; body?: unknown };
}

function renderInterface({
  networkInterface = {},
  instanceState = 'running',
  support = ENA_SUPPORT,
  patch = { status: 204 },
}: PageSetup) {
  const type = createInstanceType(INSTANCE_TYPE);
  const fetchMock = mockApi({
    [`${API}/${ENI_ID}`]: {
      body: {
        networkInterface: createNetworkInterface({
          networkInterfaceId: ENI_ID,
          status: 'in-use',
          attachment: createAttachment({ instanceId: INSTANCE_ID }),
          ...networkInterface,
        }),
      },
    },
    [`${API}/instance-options`]: {
      body: {
        instances: [
          {
            instanceId: INSTANCE_ID,
            name: null,
            state: instanceState,
            instanceType: INSTANCE_TYPE,
            availabilityZone: 'us-east-1a',
            vpcId: 'vpc-00000000000000001',
            privateIpAddresses: ['172.31.0.5'],
          },
        ],
      },
    },
    [instancesApiUrls.instanceTypes]: {
      body: instanceTypesBody([{ ...type, launchSupport: { ...type.launchSupport, ...support } }]),
    },
    [`PATCH ${API}/${ENI_ID}`]: patch,
  });
  renderApp(ec2Paths.networkInterface(ENI_ID));
  return fetchMock;
}

async function openAction(user: ReturnType<typeof userEvent.setup>, name: string) {
  await screen.findByText('02:00:00:00:00:01');
  await user.click(screen.getByRole('button', { name: 'Actions' }));
  await user.click(screen.getByRole('menuitem', { name }));
  return within(await screen.findByRole('dialog', { name }));
}

describe('Network interface settings', () => {
  describe('Manage ENA Express', () => {
    it('should enable ENA Express and its UDP traffic', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInterface({});
      const dialog = await openAction(user, 'Manage ENA Express');
      const express = dialog.getByRole('checkbox', { name: 'Enable ENA Express' });
      const udp = dialog.getByRole('checkbox', { name: 'Enable ENA Express UDP' });
      expect(udp).toBeDisabled();

      // Act
      await vi.waitFor(() => expect(express).toBeEnabled());
      await user.click(express);
      await user.click(udp);
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully changed the ENA Express settings of ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', `${API}/${ENI_ID}`)).toEqual([
        { enaExpress: { enabled: true, udpEnabled: true } },
      ]);
    });

    it('should say when the instance type does not support it', async () => {
      // Arrange
      const user = userEvent.setup();
      renderInterface({ support: { enaExpress: false } });

      // Act
      const dialog = await openAction(user, 'Manage ENA Express');

      // Assert
      expect(
        await dialog.findByText(`The instance type ${INSTANCE_TYPE} does not support ENA Express.`),
      ).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    });
  });

  describe('Manage ENA queues', () => {
    it('should go back to the default of the instance type while the instance is stopped', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInterface({
        instanceState: 'stopped',
        networkInterface: {
          attachment: createAttachment({ instanceId: INSTANCE_ID, enaQueueCount: 4 }),
        },
      });
      const dialog = await openAction(user, 'Manage ENA queues');
      await dialog.findByText('A power of 2, up to 32 for the instance type.');

      // Act
      await user.click(dialog.getByRole('button', { name: /ENA queues/ }));
      expect(await screen.findByRole('option', { name: '32' })).toBeInTheDocument();
      expect(screen.queryByRole('option', { name: '64' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('option', { name: 'Default (8)' }));
      await user.click(dialog.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText(`Successfully changed the number of ENA queues of ${ENI_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', `${API}/${ENI_ID}`)).toEqual([
        { enaQueueCount: null },
      ]);
    });

    it('should ask to stop a running instance first', async () => {
      // Arrange
      const user = userEvent.setup();
      renderInterface({});

      // Act
      const dialog = await openAction(user, 'Manage ENA queues');

      // Assert
      expect(
        await dialog.findByText('Stop the instance to change the number of ENA queues.'),
      ).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Save' })).toBeDisabled();
    });
  });

  describe('Modify public hostname type', () => {
    it('should offer the types that fit the addresses and keep the dialog open on an error', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = renderInterface({
        networkInterface: { publicIp: '3.0.0.7' },
        patch: { status: 400, body: errorBody('InvalidParameterValue', 'Not possible now') },
      });
      const dialog = await openAction(user, 'Modify public hostname type');
      expect(dialog.getByRole('radio', { name: /^Dual-stack/ })).toBeDisabled();
      expect(dialog.getByRole('radio', { name: /^IPv6/ })).toBeDisabled();
      expect(dialog.getByRole('radio', { name: /^IPv4/ })).toBeChecked();

      // Act
      await user.click(dialog.getByRole('button', { name: 'Modify' }));

      // Assert
      expect(await dialog.findByText('Not possible now')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PATCH', `${API}/${ENI_ID}`)).toEqual([
        { publicHostnameType: 'public-ipv4-dns-name' },
      ]);
    });

    it('should be off for an interface without a public address', async () => {
      // Arrange
      const user = userEvent.setup();
      renderInterface({});
      await screen.findByText('02:00:00:00:00:01');

      // Act
      await user.click(screen.getByRole('button', { name: 'Actions' }));

      // Assert
      expect(screen.getByRole('menuitem', { name: /Modify public hostname type/ })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });
  });
});
