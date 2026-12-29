import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import type { ElasticIpSummary } from '../elastic-ips/elastic-ip-types';
import { createElasticIp } from '../elastic-ips/elastic-ips-test-data';
import type { NetworkInterfaceSummary } from '../network-interfaces/network-interface-types';
import {
  createAttachment,
  createNetworkInterface,
} from '../network-interfaces/network-interfaces-test-data';
import {
  attachment,
  rootVolume,
  ROOT_VOLUME_ID,
  volume,
  VOLUME_ID,
} from '../volumes/ebs-test-data';
import {
  createInstanceDetail,
  createInstanceSummary,
  INSTANCE_ID,
  instancesApiUrls,
} from './instances-test-data';

const STOPPED_ID = 'i-00000000000000020';
const OTHER_INSTANCE_ID = 'i-00000000000000021';
const NETWORK_INTERFACES_URL = '/api/ec2/network-interfaces';
const ELASTIC_IPS_URL = '/api/ec2/elastic-ips';
const VOLUMES_URL = '/api/ec2/volumes';

function networkInterface(
  networkInterfaceId: string,
  overrides: Partial<NetworkInterfaceSummary> = {},
): NetworkInterfaceSummary {
  return createNetworkInterface({
    networkInterfaceId,
    privateIpAddress: '172.31.0.20',
    ...overrides,
  });
}

function attachedInterface(
  networkInterfaceId: string,
  instanceId: string,
  deviceIndex: number,
): NetworkInterfaceSummary {
  return networkInterface(networkInterfaceId, {
    status: 'in-use',
    attachment: createAttachment({
      attachmentId: `eni-attach-${deviceIndex}`,
      instanceId,
      deviceIndex,
      deleteOnTermination: deviceIndex === 0,
    }),
  });
}

function elasticIp(overrides: Partial<ElasticIpSummary> = {}): ElasticIpSummary {
  return createElasticIp({
    publicIp: '54.0.0.40',
    associationId: 'eipassoc-0000000000000000a',
    instanceId: INSTANCE_ID,
    networkInterfaceId: 'eni-0000000000000000a',
    networkInterfaceOwnerId: '000000000000',
    privateIpAddress: '172.31.0.5',
    ...overrides,
  });
}

/** The data volume and the root volume of INSTANCE_ID, as the volumes list reports them. */
function instanceVolumes(instanceState: string) {
  const root = rootVolume(instanceState);
  return [
    {
      ...root,
      attachments: root.attachments.map((item) => ({ ...item, instanceId: INSTANCE_ID })),
    },
    volume({ state: 'in-use', attachments: [attachment({ instanceId: INSTANCE_ID })] }),
  ];
}

function rowOf(instanceId: string): HTMLElement {
  const row = screen.getByRole('link', { name: instanceId }).closest('tr');
  if (!row) throw new Error(`No row for ${instanceId}`);
  return row;
}

async function selectInstance(user: ReturnType<typeof userEvent.setup>, instanceId: string) {
  await user.click(await screen.findByRole('checkbox', { name: `Select ${instanceId}` }));
}

/** The dropdown button; sortable column headers with the same name are buttons too. */
function menuButton(name: string): HTMLElement {
  const button = screen
    .getAllByRole('button', { name })
    .find((candidate) => candidate.hasAttribute('aria-haspopup'));
  if (!button) throw new Error(`No ${name} menu`);
  return button;
}

async function openMenu(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.click(menuButton(name));
}

/** Expandable groups cannot open in jsdom, so the actions are found through the filter. */
async function chooseAction(user: ReturnType<typeof userEvent.setup>, text: string) {
  await openMenu(user, 'Actions');
  await user.type(screen.getByRole('combobox', { name: 'Filter actions' }), text);
  return screen.getByRole('menuitem', { name: new RegExp(text) });
}

describe('InstanceListPage', () => {
  describe('when the emulator has instances', () => {
    it('should list each instance with the captured column values', async () => {
      // Arrange
      mockApi({
        [instancesApiUrls.list]: {
          body: {
            instances: [
              createInstanceSummary(),
              createInstanceSummary({
                instanceId: STOPPED_ID,
                name: null,
                state: 'stopped',
                statusChecks: null,
                tags: [],
              }),
            ],
          },
        },
      });

      // Act
      renderApp(ec2Paths.instances);

      // Assert
      expect(await screen.findByRole('link', { name: INSTANCE_ID })).toHaveAttribute(
        'href',
        ec2Paths.instance(INSTANCE_ID),
      );
      const running = within(rowOf(INSTANCE_ID));
      expect(running.getByText('web')).toBeInTheDocument();
      expect(running.getByText('Running')).toBeInTheDocument();
      expect(running.getByText('2/2 checks passed')).toBeInTheDocument();
      expect(running.getByText('t3.micro')).toBeInTheDocument();
      expect(running.getByText('default')).toBeInTheDocument();
      expect(running.getByText('Linux/UNIX')).toBeInTheDocument();
      expect(within(rowOf(STOPPED_ID)).getByText('Stopped')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /Instances/ })).toHaveTextContent('(2)');
      expect(
        screen.getByRole('combobox', {
          name: 'Filter Instance by attribute or tag (case-sensitive)',
        }),
      ).toBeInTheDocument();
    });

    it('should show the selected instance in the split panel', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } },
        [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
      });
      renderApp(ec2Paths.instances);

      // Act
      await selectInstance(user, INSTANCE_ID);

      // Assert
      expect(await screen.findByText(`${INSTANCE_ID} (web)`)).toBeInTheDocument();
      expect(await screen.findByText('Instance summary')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Status and alarms' })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Monitoring' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1, name: /Instances/ })).toHaveTextContent(
        '(1/1)',
      );
    });
  });

  describe('when the URL presets a filter', () => {
    function mockRunningAndStopped() {
      mockApi({
        [instancesApiUrls.list]: {
          body: {
            instances: [
              createInstanceSummary(),
              createInstanceSummary({
                instanceId: STOPPED_ID,
                state: 'stopped',
                statusChecks: null,
              }),
            ],
          },
        },
      });
    }

    it('should list only the instances in the state the URL names', async () => {
      // Arrange
      mockRunningAndStopped();

      // Act
      renderApp(`${ec2Paths.instances}?state=running`);

      // Assert
      expect(await screen.findByRole('link', { name: INSTANCE_ID })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: STOPPED_ID })).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Remove token Instance state = running' }),
      ).toBeInTheDocument();
    });

    it('should save the filter as a set and use, update and delete it', async () => {
      // Arrange
      window.localStorage.clear();
      mockRunningAndStopped();
      const user = userEvent.setup();
      renderApp(`${ec2Paths.instances}?state=running`);
      await screen.findByRole('link', { name: INSTANCE_ID });
      const chooseAction = async (name: string) => {
        await user.click(screen.getByRole('button', { name: 'Filter set actions' }));
        await user.click(await screen.findByRole('menuitem', { name }));
      };

      // Act: save the filter
      await chooseAction('Save as new filter set');
      let dialog = await screen.findByRole('dialog', { name: 'Save filter set' });
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(within(dialog).getByText('Enter a name.')).toBeInTheDocument();
      await user.type(within(dialog).getByRole('textbox', { name: 'Filter set name' }), 'Up');
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));
      expect(await screen.findByText('Successfully saved filter set Up')).toBeInTheDocument();

      // Act: clear the filter, then choose the set
      await user.click(screen.getByRole('button', { name: 'Clear filters' }));
      expect(await screen.findByRole('link', { name: STOPPED_ID })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Saved filter sets/ }));
      await user.click(await screen.findByRole('option', { name: 'Up' }));

      // Assert
      expect(
        await screen.findByRole('button', { name: 'Remove token Instance state = running' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: STOPPED_ID })).not.toBeInTheDocument();

      // Act: update and delete it
      await chooseAction('Update current filter set');
      expect(await screen.findByText('Successfully updated filter set Up')).toBeInTheDocument();
      await chooseAction('Delete current filter set');
      dialog = await screen.findByRole('dialog', { name: 'Delete filter set' });
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert: the filter of the list stays
      expect(await screen.findByText('Successfully deleted filter set Up')).toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: 'Remove token Instance state = running' }),
      ).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: /Saved filter sets/ }));
      expect(await screen.findByText('No filter sets')).toBeInTheDocument();
    });

    it('should drop the filter when a link opens the list without one', async () => {
      // Arrange
      const user = userEvent.setup();
      mockRunningAndStopped();
      renderApp(`${ec2Paths.instances}?state=running`);
      await screen.findByRole('link', { name: INSTANCE_ID });

      // Act
      const sideNavigation = screen.getByRole('navigation', { name: 'Service navigation' });
      await user.click(within(sideNavigation).getByRole('link', { name: 'Instances' }));

      // Assert
      expect(await screen.findByRole('link', { name: STOPPED_ID })).toBeInTheDocument();
    });
  });

  describe('when the emulator has no instances', () => {
    it('should show the captured empty state', async () => {
      // Arrange
      mockApi({ [instancesApiUrls.list]: { body: { instances: [] } } });

      // Act
      renderApp(ec2Paths.instances);

      // Assert
      expect(await screen.findByText('No instances')).toBeInTheDocument();
      expect(screen.getByText('You do not have any instances in this region')).toBeInTheDocument();
    });
  });

  describe('Instance state', () => {
    it('should enable the items the running instance allows', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } } });
      renderApp(ec2Paths.instances);
      await screen.findByRole('link', { name: INSTANCE_ID });
      expect(menuButton('Instance state')).toBeDisabled();

      // Act
      await selectInstance(user, INSTANCE_ID);
      await openMenu(user, 'Instance state');

      // Assert
      expect(screen.getByRole('menuitem', { name: 'Stop instance' })).not.toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByRole('menuitem', { name: 'Start instance' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
      expect(screen.getByRole('menuitem', { name: 'Hibernate instance' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should stop the selected instance after confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } },
        [`POST ${instancesApiUrls.state('stop')}`]: { status: 204 },
      });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);
      await openMenu(user, 'Instance state');
      await user.click(screen.getByRole('menuitem', { name: 'Stop instance' }));
      const dialog = await screen.findByRole('dialog', { name: 'Stop instance?' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Stop' }));

      // Assert
      expect(
        await screen.findByText(`Successfully initiated stopping of ${INSTANCE_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', instancesApiUrls.state('stop'))).toEqual([
        { instanceIds: [INSTANCE_ID] },
      ]);
    });

    it('should ask for "delete" before terminating', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } },
        [`POST ${instancesApiUrls.state('terminate')}`]: { status: 204 },
      });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);
      await openMenu(user, 'Instance state');
      await user.click(screen.getByRole('menuitem', { name: 'Terminate (delete) instance' }));
      const dialog = await screen.findByRole('dialog', { name: 'Terminate (delete) instance?' });
      const confirm = within(dialog).getByRole('button', { name: 'Terminate (delete)' });
      expect(confirm).toBeDisabled();

      // Act
      await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
      await user.click(confirm);

      // Assert
      expect(
        await screen.findByText(`Successfully terminated (deleted) ${INSTANCE_ID}`),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', instancesApiUrls.state('terminate'))).toEqual([
        { instanceIds: [INSTANCE_ID] },
      ]);
    });

    it('should show the emulator message when termination protection refuses', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } },
        [`POST ${instancesApiUrls.state('terminate')}`]: {
          status: 400,
          body: errorBody('OperationNotPermitted', 'The instance may not be terminated.'),
        },
      });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);
      await openMenu(user, 'Instance state');
      await user.click(screen.getByRole('menuitem', { name: 'Terminate (delete) instance' }));
      const dialog = await screen.findByRole('dialog', { name: 'Terminate (delete) instance?' });

      // Act
      await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Terminate (delete)' }));

      // Assert
      expect(await screen.findByText('The instance may not be terminated.')).toBeInTheDocument();
    });
  });

  describe('Actions', () => {
    it.each([
      ['Instance state', 'Terminate (delete) instance'],
      ['Actions', 'Monitor and troubleshoot'],
    ])('should open %s outside the page, where no split panel covers it', async (menu, item) => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } } });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);

      // Act
      await openMenu(user, menu);

      // Assert
      expect(screen.getByRole('main')).not.toContainElement(
        screen.getByRole('menuitem', { name: item }),
      );
    });

    it('should turn on detailed monitoring from Monitor and troubleshoot', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } },
        [instancesApiUrls.detail(INSTANCE_ID)]: { body: { instance: createInstanceDetail() } },
        [`PUT ${instancesApiUrls.setting(INSTANCE_ID, 'monitoring')}`]: { status: 204 },
      });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);
      await user.click(await chooseAction(user, 'Manage detailed monitoring'));
      const dialog = await screen.findByRole('dialog', { name: 'Manage detailed monitoring' });

      // Act
      await user.click(within(dialog).getByRole('checkbox', { name: /Enable/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Confirm' }));

      // Assert
      expect(
        await screen.findByText(`Successfully enabled detailed monitoring for ${INSTANCE_ID}`),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(fetchMock, 'PUT', instancesApiUrls.setting(INSTANCE_ID, 'monitoring')),
      ).toEqual([{ enabled: true }]);
    });

    it.each(['Change instance type', 'Change CPU options'])(
      'should keep %s disabled while the instance runs',
      async (text) => {
        // Arrange
        const user = userEvent.setup();
        mockApi({ [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } } });
        renderApp(ec2Paths.instances);
        await selectInstance(user, INSTANCE_ID);

        // Act
        const item = await chooseAction(user, text);

        // Assert
        expect(item).toHaveAttribute('aria-disabled', 'true');
      },
    );

    it('should say why actions are off for a running and a stopped instance together', async () => {
      // Arrange
      const user = userEvent.setup();
      const instances = [
        createInstanceSummary(),
        createInstanceSummary({ instanceId: STOPPED_ID, state: 'stopped' }),
      ];
      mockApi({ [instancesApiUrls.list]: { body: { instances } } });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);
      await selectInstance(user, STOPPED_ID);

      // Act
      await openMenu(user, 'Actions');
      const filter = screen.getByRole('combobox', { name: 'Filter actions' });
      const reasonOf = async (text: string) => {
        await user.clear(filter);
        await user.type(filter, text);
        return screen.getByRole('menuitem', { name: new RegExp(text) });
      };

      // Assert
      expect(await reasonOf('Stop instance')).toHaveAccessibleDescription(
        expect.stringContaining(
          'This action is available when every selected instance is running.',
        ),
      );
      for (const text of ['Change security groups', 'Edit user data', 'Attach volume']) {
        expect(await reasonOf(text)).toHaveAccessibleDescription(
          expect.stringContaining('This action is available for one instance at a time.'),
        );
      }
    });
  });

  describe('Actions that span areas', () => {
    it('should attach an available network interface of the instance’s zone and VPC', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } },
        [NETWORK_INTERFACES_URL]: {
          body: {
            networkInterfaces: [
              networkInterface('eni-0000000000000000a'),
              networkInterface('eni-0000000000000000b', { availabilityZone: 'us-east-1c' }),
              networkInterface('eni-0000000000000000c', { vpcId: 'vpc-00000000000000002' }),
              attachedInterface('eni-0000000000000000d', OTHER_INSTANCE_ID, 1),
              networkInterface('eni-0000000000000000e'),
            ],
          },
        },
        [`POST ${NETWORK_INTERFACES_URL}/eni-0000000000000000e/attach`]: {
          body: { attachmentId: 'eni-attach-0e' },
        },
      });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);
      await user.click(await chooseAction(user, 'Attach network interface'));
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Attach network interface' }),
      );
      await user.click(await dialog.findByRole('button', { name: /Network interface/ }));

      // Act
      expect(await screen.findByRole('option', { name: /eni-0000000000000000a/ })).toBeVisible();
      for (const excluded of ['b', 'c', 'd']) {
        expect(
          screen.queryByRole('option', { name: new RegExp(`eni-000000000000000${excluded}`) }),
        ).not.toBeInTheDocument();
      }
      await user.click(screen.getByRole('option', { name: /eni-0000000000000000e/ }));
      await user.click(dialog.getByRole('button', { name: 'Attach' }));

      // Assert
      expect(
        await screen.findByText('Successfully attached network interface eni-0000000000000000e'),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(
          fetchMock,
          'POST',
          `${NETWORK_INTERFACES_URL}/eni-0000000000000000e/attach`,
        ),
      ).toEqual([{ instanceId: INSTANCE_ID }]);
    });

    it('should detach the secondary network interface and never offer the primary one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } },
        [NETWORK_INTERFACES_URL]: {
          body: {
            networkInterfaces: [
              attachedInterface('eni-0000000000000000a', INSTANCE_ID, 0),
              attachedInterface('eni-0000000000000000b', INSTANCE_ID, 1),
            ],
          },
        },
        [`POST ${NETWORK_INTERFACES_URL}/eni-0000000000000000b/detach`]: { status: 204 },
      });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);
      await user.click(await chooseAction(user, 'Detach network interface'));
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Detach network interface' }),
      );
      await dialog.findByText('eni-0000000000000000b');

      // Act
      await user.click(dialog.getByRole('button', { name: 'Detach' }));

      // Assert
      expect(
        await screen.findByText('Successfully detached network interface eni-0000000000000000b'),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(
          fetchMock,
          'POST',
          `${NETWORK_INTERFACES_URL}/eni-0000000000000000b/detach`,
        ),
      ).toEqual([{ attachmentId: 'eni-attach-1', force: false }]);
    });

    it('should disassociate the instance’s Elastic IP address', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } },
        [ELASTIC_IPS_URL]: {
          body: {
            addresses: [
              elasticIp(),
              elasticIp({
                allocationId: 'eipalloc-0000000000000000b',
                publicIp: '54.0.0.41',
                associationId: 'eipassoc-0000000000000000b',
                instanceId: OTHER_INSTANCE_ID,
              }),
            ],
          },
        },
        [`POST ${ELASTIC_IPS_URL}/eipalloc-0000000000000000a/disassociate`]: { status: 204 },
      });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);
      await user.click(await chooseAction(user, 'Disassociate Elastic IP address'));
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Disassociate Elastic IP address' }),
      );
      await dialog.findByText('54.0.0.40');

      // Act
      await user.click(dialog.getByRole('button', { name: 'Disassociate' }));

      // Assert
      expect(
        await screen.findByText('Elastic IP address disassociated successfully.'),
      ).toBeInTheDocument();
      expect(
        getRequestBodies(
          fetchMock,
          'POST',
          `${ELASTIC_IPS_URL}/eipalloc-0000000000000000a/disassociate`,
        ),
      ).toEqual([{ associationId: 'eipassoc-0000000000000000a' }]);
    });

    it('should link Attach volume to the attach page with the instance chosen', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } } });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);

      // Act
      const attachVolume = await chooseAction(user, 'Attach volume');

      // Assert
      expect(attachVolume).toHaveAttribute('href', `/ec2/volumes/attach?instanceId=${INSTANCE_ID}`);
    });

    it('should detach a data volume and keep the root volume of a running instance out', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [instancesApiUrls.list]: { body: { instances: [createInstanceSummary()] } },
        [VOLUMES_URL]: { body: { volumes: instanceVolumes('running') } },
        [`POST ${VOLUMES_URL}/${VOLUME_ID}/detach`]: { status: 204 },
      });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);
      await user.click(await chooseAction(user, 'Detach volume'));
      const dialog = within(await screen.findByRole('dialog', { name: 'Detach volume' }));
      await user.click(await dialog.findByRole('button', { name: /Volume/ }));

      // Act
      expect(await screen.findByRole('option', { name: new RegExp(VOLUME_ID) })).toBeVisible();
      expect(
        screen.queryByRole('option', { name: new RegExp(ROOT_VOLUME_ID) }),
      ).not.toBeInTheDocument();
      await user.click(screen.getByRole('option', { name: new RegExp(VOLUME_ID) }));
      await user.click(dialog.getByRole('button', { name: 'Detach' }));

      // Assert
      expect(await screen.findByText(`Successfully detached volume ${VOLUME_ID}.`)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', `${VOLUMES_URL}/${VOLUME_ID}/detach`)).toEqual([
        { force: false },
      ]);
    });

    it('should offer the root volume once the instance is stopped', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        [instancesApiUrls.list]: {
          body: { instances: [createInstanceSummary({ state: 'stopped', statusChecks: null })] },
        },
        [VOLUMES_URL]: { body: { volumes: instanceVolumes('stopped') } },
      });
      renderApp(ec2Paths.instances);
      await selectInstance(user, INSTANCE_ID);
      await user.click(await chooseAction(user, 'Detach volume'));
      const dialog = within(await screen.findByRole('dialog', { name: 'Detach volume' }));

      // Act
      await user.click(await dialog.findByRole('button', { name: /Volume/ }));

      // Assert
      expect(await screen.findByRole('option', { name: new RegExp(ROOT_VOLUME_ID) })).toBeVisible();
    });
  });

  describe('when renaming an instance in place', () => {
    it('should save the Name tag and keep the other tags', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        [instancesApiUrls.list]: {
          body: {
            instances: [
              createInstanceSummary({
                tags: [
                  { key: 'Name', value: 'web' },
                  { key: 'team', value: 'blue' },
                ],
              }),
            ],
          },
        },
        [`PUT ${instancesApiUrls.tags(INSTANCE_ID)}`]: { status: 204 },
      });
      renderApp(ec2Paths.instances);
      await user.click(await screen.findByRole('button', { name: `Edit ${INSTANCE_ID} Name` }));
      const input = screen.getByRole('textbox', { name: `Name of ${INSTANCE_ID}` });

      // Act
      await user.clear(input);
      await user.type(input, 'api');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      await waitFor(() =>
        expect(getRequestBodies(fetchMock, 'PUT', instancesApiUrls.tags(INSTANCE_ID))).toEqual([
          {
            loaded: [
              { key: 'Name', value: 'web' },
              { key: 'team', value: 'blue' },
            ],
            tags: [
              { key: 'team', value: 'blue' },
              { key: 'Name', value: 'api' },
            ],
          },
        ]),
      );
    });
  });
});
