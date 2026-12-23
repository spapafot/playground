import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { createVpcSummary, VPCS_API } from '../vpcs/vpc-test-data';
import { CONTROL_ID, CONTROLS_API, createEncryptionControl } from './encryption-control-test-data';

const LIST_PATH = '/vpc/vpcs/encryption-controls';
const DETAILS_PATH = `${LIST_PATH}/${CONTROL_ID}`;
const DETAILS_API = `${CONTROLS_API}/${CONTROL_ID}`;
const BLOCKING_API = `${DETAILS_API}/blocking-resources`;
const EC2_VPCS_API = '/api/ec2/network/vpcs';
const EC2_VPC = {
  vpcId: 'vpc-0aaa',
  name: 'app',
  cidrBlock: '10.200.0.0/16',
  isDefault: false,
  state: 'available',
};

describe('VPC encryption controls list', () => {
  it('should open as the second tab of Your VPCs', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [VPCS_API]: { body: { vpcs: [createVpcSummary()] } },
      [CONTROLS_API]: { body: { encryptionControls: [createEncryptionControl()] } },
    });
    renderApp('/vpc/vpcs');

    // Act
    await user.click(await screen.findByRole('tab', { name: 'VPC encryption controls' }));

    // Assert
    expect(await screen.findByRole('link', { name: CONTROL_ID })).toHaveAttribute(
      'href',
      DETAILS_PATH,
    );
    expect(screen.getByRole('cell', { name: 'Monitor' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Your VPCs' })).toBeInTheDocument();
  });

  it('should delete a control and keep the message after its row is gone', async () => {
    // Arrange
    const user = userEvent.setup();
    let encryptionControls = [createEncryptionControl()];
    mockApi({
      '/api/services': lateRoute({ body: { services: [] } }),
      [CONTROLS_API]: () => ({ body: { encryptionControls } }),
      [`DELETE ${DETAILS_API}`]: () => {
        encryptionControls = [];
        return { status: 204 };
      },
    });
    renderApp(LIST_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${CONTROL_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Delete encryption control' }));
    await user.type(await screen.findByRole('textbox', { name: /delete/i }), 'delete');
    await user.click(screen.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(`Encryption control ${CONTROL_ID} was deleted.`),
    ).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('No encryption controls')).toBeInTheDocument();
  });
});

describe('Encryption control details', () => {
  it('should show the exclusions and the resources that block Enforce mode', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [DETAILS_API]: {
        body: { encryptionControl: createEncryptionControl({ mode: 'enforce' }, ['nat-gateway']) },
      },
      [BLOCKING_API]: {
        body: {
          blockingResources: [{ id: 'i-0abc', type: 'instance', description: 'No encryption.' }],
        },
      },
    });
    renderApp(DETAILS_PATH);

    // Act
    const exclusion = await screen.findByRole('row', { name: /NAT gateway/ });
    const states = [exclusion, screen.getByRole('row', { name: /VPC peering/ })].map(
      (row) => within(row).getByText(/abled$/).textContent,
    );
    await user.click(screen.getByRole('tab', { name: 'Blocking resources' }));

    // Assert
    expect(states).toEqual(['Enabled', 'Disabled']);
    expect(await screen.findByRole('row', { name: /i-0abc/ })).toHaveTextContent('No encryption.');
  });

  it('should say when the control does not exist', async () => {
    // Arrange
    mockApi({
      [DETAILS_API]: {
        status: 404,
        body: errorBody('InvalidVpcEncryptionControlId.NotFound', 'not found'),
      },
    });

    // Act
    renderApp(DETAILS_PATH);

    // Assert
    expect(await screen.findByText('Encryption control not found')).toBeInTheDocument();
  });
});

describe('Create encryption control', () => {
  it('should create a control for the VPC of the link', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [EC2_VPCS_API]: { body: { vpcs: [EC2_VPC] } },
      [CONTROLS_API]: { body: { encryptionControls: [] } },
      [`POST ${CONTROLS_API}`]: {
        status: 201,
        body: { encryptionControl: createEncryptionControl() },
      },
      [DETAILS_API]: { body: { encryptionControl: createEncryptionControl() } },
    });
    renderApp(`${LIST_PATH}/create?vpcId=vpc-0aaa`);

    // Act
    await user.type(
      await screen.findByPlaceholderText('my-encryption-control-01'),
      'app-encryption',
    );
    await user.click(screen.getByRole('button', { name: 'Create encryption control' }));

    // Assert
    expect(
      await screen.findByText(`Encryption control ${CONTROL_ID} was created.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CONTROLS_API)).toEqual([
      { name: 'app-encryption', vpcId: 'vpc-0aaa', tags: [] },
    ]);
  });

  it('should refuse a VPC that has a control', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [EC2_VPCS_API]: { body: { vpcs: [EC2_VPC] } },
      [CONTROLS_API]: { body: { encryptionControls: [createEncryptionControl()] } },
    });

    // Act
    renderApp(`${LIST_PATH}/create?vpcId=vpc-0aaa`);
    const error = await screen.findByText('This VPC already has an encryption control.');
    await user.click(screen.getByRole('button', { name: 'Create encryption control' }));

    // Assert
    expect(error).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CONTROLS_API)).toEqual([]);
  });
});

describe('Modify encryption control', () => {
  it('should warn about blocking resources and send the exclusions with Enforce mode', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [DETAILS_API]: {
        body: { encryptionControl: createEncryptionControl({}, ['internet-gateway']) },
      },
      [BLOCKING_API]: {
        body: { blockingResources: [{ id: 'i-0abc', type: 'instance', description: null }] },
      },
      [`PUT ${DETAILS_API}`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/modify`);

    // Act
    const enforce = await screen.findByRole('radio', { name: /Enforce mode/ });
    const warningInMonitorMode = screen.queryByText(/i-0abc/);
    await user.click(enforce);
    const warning = screen.getByText(/i-0abc/);
    await user.click(screen.getByRole('checkbox', { name: /NAT gateway/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(warningInMonitorMode).not.toBeInTheDocument();
    expect(warning).toHaveTextContent('AWS refuses Enforce mode');
    expect(
      await screen.findByText(`Encryption control ${CONTROL_ID} was updated.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', DETAILS_API)).toEqual([
      {
        mode: 'enforce',
        exclusions: ['internet-gateway', 'nat-gateway'],
        previousExclusions: ['internet-gateway'],
      },
    ]);
  });

  it('should send Monitor mode without exclusions', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [DETAILS_API]: {
        body: { encryptionControl: createEncryptionControl({ mode: 'enforce' }) },
      },
      [BLOCKING_API]: { body: { blockingResources: [] } },
      [`PUT ${DETAILS_API}`]: { status: 204 },
    });
    renderApp(`${DETAILS_PATH}/modify`);

    // Act
    await user.click(await screen.findByRole('radio', { name: /Monitor mode/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    await screen.findByText(`Encryption control ${CONTROL_ID} was updated.`);
    expect(getRequestBodies(fetchMock, 'PUT', DETAILS_API)).toEqual([{ mode: 'monitor' }]);
  });
});
