import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { secretsManagerPaths } from '../secretsmanager-paths';
import { createSecretDetail, ROTATION_FUNCTION, secretApiUrl } from '../secretsmanager-test-data';
import type { SecretDetail } from '../secretsmanager-types';
import { createSecretVersion, SECRET_NAME, secretPageRoutes } from './secret-page-test-data';

const ROTATION_URL = secretApiUrl(SECRET_NAME, '/rotation');
const ROTATE_URL = secretApiUrl(SECRET_NAME, '/rotate');

const rotatingSecret: SecretDetail = createSecretDetail(SECRET_NAME, {
  rotationEnabled: true,
  rotation: {
    enabled: true,
    lambdaArn: ROTATION_FUNCTION.functionArn,
    automaticallyAfterDays: null,
    scheduleExpression: 'rate(10 days)',
    duration: '3h',
    lastRotatedDate: '2026-11-21T09:00:00.000Z',
    nextRotationDate: '2026-12-01T09:00:00.000Z',
  },
});

function loadedRotation({ rotation }: SecretDetail) {
  const { enabled, lambdaArn, automaticallyAfterDays, scheduleExpression, duration } = rotation;
  return { enabled, lambdaArn, automaticallyAfterDays, scheduleExpression, duration };
}

function valueOf(label: string): string | null | undefined {
  return screen.getByText(label).closest('dt')?.nextElementSibling?.textContent;
}

describe('Secret page Rotation tab', () => {
  it('should show the rotation configuration with a link to the function', async () => {
    // Arrange
    mockApi(secretPageRoutes(rotatingSecret));

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));

    // Assert
    expect(await screen.findByText('Rotation configuration')).toBeInTheDocument();
    expect(valueOf('Rotation status')).toBe('Enabled');
    expect(valueOf('Rotation schedule')).toBe('rate(10 days)');
    expect(valueOf('Window duration')).toBe('3 hours');
    expect(valueOf('Last rotated date (UTC)')).toBe('November 21, 2026, 09:00:00');
    expect(valueOf('Next rotation date (UTC)')).toBe('December 1, 2026, 09:00:00');
    expect(screen.getByRole('link', { name: ROTATION_FUNCTION.functionName })).toHaveAttribute(
      'href',
      `/lambda/functions/${ROTATION_FUNCTION.functionName}`,
    );
  });

  it('should save the edited schedule through RotateSecret', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      secretPageRoutes(rotatingSecret, { [`PUT ${ROTATION_URL}`]: { status: 204 } }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    await user.click(await screen.findByRole('button', { name: 'Edit rotation' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit rotation' });
    const every = within(dialog).getByRole('spinbutton', { name: 'Every N days' });

    // Act
    await user.clear(every);
    await user.type(every, '20');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Rotation configuration of secret ${SECRET_NAME} updated.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([
      {
        rules: { scheduleExpression: 'rate(20 days)', duration: '3h' },
        rotateImmediately: false,
        loaded: loadedRotation(rotatingSecret),
      },
    ]);
  });

  it('should save days of the week and a start time as a cron() schedule', async () => {
    // Arrange: Secrets Manager answers a day count next to a cron() schedule
    const user = userEvent.setup();
    const saturdays: SecretDetail = {
      ...rotatingSecret,
      rotation: {
        ...rotatingSecret.rotation,
        automaticallyAfterDays: 7,
        scheduleExpression: 'cron(0 18 ? * SAT *)',
      },
    };
    const fetchMock = mockApi(
      secretPageRoutes(saturdays, { [`PUT ${ROTATION_URL}`]: { status: 204 } }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    await user.click(await screen.findByRole('button', { name: 'Edit rotation' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit rotation' });
    expect(within(dialog).getByRole('button', { name: / Time unit / })).toHaveTextContent('Weeks');

    // Act
    await user.click(within(dialog).getByRole('button', { name: / Days of the week/ }));
    await user.click(await screen.findByRole('option', { name: 'Monday' }));
    await user.click(within(dialog).getByRole('button', { name: / Start time / }));
    await user.click(await screen.findByRole('option', { name: '20:00' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Rotation configuration of secret ${SECRET_NAME} updated.`);
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([
      {
        rules: { scheduleExpression: 'cron(0 20 ? * MON,SAT *)', duration: '3h' },
        rotateImmediately: false,
        loaded: loadedRotation(saturdays),
      },
    ]);
  });

  it('should turn rotation on again with the typed schedule when it was turned off meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    const secretUrl = secretApiUrl(SECRET_NAME);
    const elsewhere: SecretDetail = {
      ...rotatingSecret,
      rotation: {
        ...rotatingSecret.rotation,
        enabled: false,
        scheduleExpression: 'rate(8 hours)',
        duration: '5h',
      },
    };
    const fetchMock = mockApi(
      secretPageRoutes(rotatingSecret, {
        ...changedElsewhere({
          read: `GET ${secretUrl}`,
          save: `PUT ${ROTATION_URL}`,
          before: { secret: rotatingSecret },
          after: { secret: elsewhere },
        }),
      }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    await user.click(await screen.findByRole('button', { name: 'Edit rotation' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit rotation' });
    const every = within(dialog).getByRole('spinbutton', { name: 'Every N days' });
    await user.clear(every);
    await user.type(every, '20');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await within(dialog).findByText('The rotation changed since you opened this page'),
    ).toBeInTheDocument();
    expect(every).toHaveValue(20);
    expect(within(dialog).getByRole('checkbox', { name: 'Automatic rotation' })).toBeChecked();
    // The window of the other schedule does not get mixed into the one of the user
    expect(within(dialog).getByText('Automatic rotation: off')).toBeInTheDocument();
    expect(
      within(dialog).getByText('Rotation schedule: rate(8 hours), window 5 hours'),
    ).toBeInTheDocument();
    // The function is the same one, so the save does not replace it
    expect(within(dialog).queryByText(/Lambda rotation function: /)).not.toBeInTheDocument();

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Rotation configuration of secret ${SECRET_NAME} updated.`);
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)[1]).toEqual({
      lambdaArn: elsewhere.rotation.lambdaArn,
      rules: { scheduleExpression: 'rate(20 days)', duration: '3h' },
      rotateImmediately: false,
      loaded: loadedRotation(elsewhere),
    });
  });

  it('should send nothing when the rotation was not changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(secretPageRoutes(rotatingSecret));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    await user.click(await screen.findByRole('button', { name: 'Edit rotation' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit rotation' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit rotation' })).toBeNull());
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([]);
  });

  it('should turn automatic rotation off through CancelRotateSecret', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      secretPageRoutes(rotatingSecret, { [`DELETE ${ROTATION_URL}`]: { status: 204 } }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    await user.click(await screen.findByRole('button', { name: 'Edit rotation' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit rotation' });

    // Act
    await user.click(within(dialog).getByRole('checkbox', { name: 'Automatic rotation' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText(`Automatic rotation of secret ${SECRET_NAME} turned off.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', ROTATION_URL)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([]);
  });

  it('should require a rotation function before turning rotation on', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    await user.click(await screen.findByRole('button', { name: 'Edit rotation' }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit rotation' });
    await user.click(within(dialog).getByRole('checkbox', { name: 'Automatic rotation' }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(within(dialog).getByText('Choose a Lambda rotation function.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([]);
  });

  it('should rotate immediately after a confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      secretPageRoutes(rotatingSecret, { [`POST ${ROTATE_URL}`]: { status: 204 } }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    await user.click(await screen.findByRole('button', { name: 'Rotate secret immediately' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rotate secret immediately' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Rotate' }));

    // Assert
    expect(await screen.findByText(`Rotation of secret ${SECRET_NAME} started.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', ROTATE_URL)).toHaveLength(1);
  });

  it('should show a refused rotation inside the modal', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = "A previous rotation isn't complete. That rotation will be reattempted.";
    mockApi(
      secretPageRoutes(rotatingSecret, {
        [`POST ${ROTATE_URL}`]: {
          status: 400,
          body: errorBody('InvalidRequestException', message),
        },
      }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    await user.click(await screen.findByRole('button', { name: 'Rotate secret immediately' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rotate secret immediately' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Rotate' }));

    // Assert
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
  });

  it('should disable rotating immediately without a rotation function', async () => {
    // Arrange
    mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));

    // Assert
    expect(
      await screen.findByRole('button', { name: 'Rotate secret immediately' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(valueOf('Rotation status')).toBe('Disabled');
    expect(valueOf('Lambda rotation function')).toBe('-');
  });

  it('should disable rotating immediately when rotation was turned off but the function stays set', async () => {
    // Arrange: CancelRotateSecret keeps the function ARN, and RotateSecret would turn rotation on
    mockApi(
      secretPageRoutes({
        ...rotatingSecret,
        rotation: { ...rotatingSecret.rotation, enabled: false },
      }),
    );

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));

    // Assert
    expect(
      await screen.findByRole('button', { name: 'Rotate secret immediately' }),
    ).toHaveAttribute('aria-disabled', 'true');
    expect(valueOf('Lambda rotation function')).toBe(ROTATION_FUNCTION.functionName);
  });
});

describe('Secret page Versions tab', () => {
  it('should list every version with its staging labels, newest first', async () => {
    // Arrange
    mockApi(
      secretPageRoutes(createSecretDetail(SECRET_NAME), {
        [secretApiUrl(SECRET_NAME, '/versions')]: {
          body: {
            versions: [
              createSecretVersion('v-old', {
                stages: [],
                createdDate: '2026-11-21T08:00:00.000Z',
              }),
              createSecretVersion('v-current', {
                stages: ['AWSCURRENT', 'AWSPENDING'],
                createdDate: '2026-11-21T10:00:00.000Z',
                lastAccessedDate: '2026-11-21T00:00:00.000Z',
              }),
              createSecretVersion('v-previous', {
                stages: ['AWSPREVIOUS'],
                createdDate: '2026-11-21T09:00:00.000Z',
              }),
            ],
          },
        },
      }),
    );

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'versions'));

    // Assert
    expect(await screen.findByText('v-current')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /Secret versions/ })).toHaveTextContent('(3)');
    expect(screen.getAllByRole('rowheader').map((header) => header.textContent)).toEqual([
      'v-current',
      'v-previous',
      'v-old',
    ]);
    const old = screen.getByText('v-old').closest('tr');
    if (!old) throw new Error('No row for v-old');
    expect(within(old).getAllByRole('cell')[0]).toHaveTextContent('-');
    const current = screen.getByText('v-current').closest('tr');
    if (!current) throw new Error('No row for v-current');
    expect(within(current).getByText('AWSCURRENT')).toBeInTheDocument();
    expect(within(current).getByText('AWSPENDING')).toBeInTheDocument();
    expect(within(current).getByText('November 21, 2026')).toBeInTheDocument();
    expect(within(current).getByText('November 21, 2026, 10:00:00')).toBeInTheDocument();
  });
});
