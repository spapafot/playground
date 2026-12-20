import { screen } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createUserDetail, iamApiUrls } from '../iam-test-data';

const USER_NAME = 'developer';
const USER_API_PATH = iamApiUrls.user(USER_NAME);
const DEVICE_NAME = 'developer-phone';
const MFA_SERIAL = `arn:aws:iam::000000000000:mfa/${DEVICE_NAME}`;
const CREATE_DEVICE_PATH = '/api/iam/virtual-mfa-devices';
const DELETE_DEVICE_PATH = `${CREATE_DEVICE_PATH}?serialNumber=${encodeURIComponent(MFA_SERIAL)}`;

function mockAssignApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [USER_API_PATH]: { body: { user: createUserDetail(USER_NAME) } },
    [`POST ${CREATE_DEVICE_PATH}`]: {
      status: 201,
      body: {
        device: { serialNumber: MFA_SERIAL, secretKey: 'JBSWY3DPEHPK3PXP', qrCodePng: 'iVBORw0K' },
      },
    },
    [`DELETE ${DELETE_DEVICE_PATH}`]: { status: 204 },
    ...extraRoutes,
  });
}

async function goToSetUp(user: UserEvent) {
  await user.type(await screen.findByLabelText('Device name'), DEVICE_NAME);
  await user.click(screen.getByRole('button', { name: 'Next' }));
  await screen.findByLabelText('MFA code 1');
}

function wasDeviceDeleted(fetchMock: ReturnType<typeof mockApi>): boolean {
  return fetchMock.mock.calls.some(
    ([url, init]) =>
      String(url).endsWith(DELETE_DEVICE_PATH) &&
      (init as RequestInit | undefined)?.method === 'DELETE',
  );
}

describe('AssignMfaDevicePage', () => {
  it('should assign the device with two codes from the app', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAssignApi({
      [`POST ${USER_API_PATH}/mfa-devices`]: { status: 204 },
    });
    renderApp(`/iam/users/${USER_NAME}/mfa/assign`);
    await goToSetUp(user);
    await user.click(screen.getByRole('button', { name: 'Show secret key' }));
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeVisible();
    await user.type(screen.getByLabelText('MFA code 1'), '123456');
    await user.type(screen.getByLabelText('MFA code 2'), '654321');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add MFA' }));

    // Assert
    expect(await screen.findByText(`MFA device ${DEVICE_NAME} assigned.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${USER_API_PATH}/mfa-devices`)).toEqual([
      { serialNumber: MFA_SERIAL, authenticationCode1: '123456', authenticationCode2: '654321' },
    ]);
    expect(wasDeviceDeleted(fetchMock)).toBe(false);
  });

  it('should show codes IAM refuses on the second code field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockAssignApi({
      [`POST ${USER_API_PATH}/mfa-devices`]: {
        status: 403,
        body: errorBody(
          'InvalidAuthenticationCodeException',
          'Authentication code for device is not valid.',
        ),
      },
    });
    renderApp(`/iam/users/${USER_NAME}/mfa/assign`);
    await goToSetUp(user);
    await user.type(screen.getByLabelText('MFA code 1'), '123456');
    await user.type(screen.getByLabelText('MFA code 2'), '654321');

    // Act
    await user.click(screen.getByRole('button', { name: 'Add MFA' }));

    // Assert
    expect(await screen.findByText('Authentication code for device is not valid.')).toBeVisible();
  });

  it('should delete the unassigned device when the user cancels', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockAssignApi();
    renderApp(`/iam/users/${USER_NAME}/mfa/assign`);
    await goToSetUp(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    // Assert
    expect(wasDeviceDeleted(fetchMock)).toBe(true);
  });

  it('should show a taken device name on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockAssignApi({
      [`POST ${CREATE_DEVICE_PATH}`]: {
        status: 409,
        body: errorBody('EntityAlreadyExistsException', 'MFA device already exists.'),
      },
    });
    renderApp(`/iam/users/${USER_NAME}/mfa/assign`);
    await user.type(await screen.findByLabelText('Device name'), DEVICE_NAME);

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(await screen.findByText('MFA device already exists.')).toBeVisible();
  });
});
