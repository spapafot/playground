import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { secretsManagerPaths } from '../secretsmanager-paths';
import {
  createRotationSettings,
  createSecretDetail,
  createSecretSummary,
  ROTATION_FUNCTION,
  secretApiUrl,
  secretArn,
  SECRETS_LIST_URL,
} from '../secretsmanager-test-data';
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

/** Opens the dialog and waits until it has read the rotation settings. */
async function openEditRotation(user: UserEvent): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: 'Edit rotation' }));
  await screen.findByRole('checkbox', { name: 'Automatic rotation' });
  return screen.getByRole('dialog', { name: 'Edit rotation configuration' });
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
    expect(valueOf('Last rotated date (UTC)')).toBe('November 21, 2026 at 09:00:00');
    expect(valueOf('Next rotation date (UTC)')).toBe('Tue, December 1, 2026 at 09:00:00 UTC');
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
    const dialog = await openEditRotation(user);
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

  it('should save a day of the week and a start time as a cron() schedule', async () => {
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
    const dialog = await openEditRotation(user);
    expect(within(dialog).getByRole('button', { name: /^Time unit / })).toHaveTextContent('Weeks');

    // Act
    await user.click(within(dialog).getByRole('button', { name: /^Day of week/ }));
    await user.click(await screen.findByRole('option', { name: 'Monday' }));
    const startTime = within(dialog).getByRole('textbox', { name: /^Start time/ });
    await user.clear(startTime);
    await user.type(startTime, '20');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Rotation configuration of secret ${SECRET_NAME} updated.`);
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([
      {
        rules: { scheduleExpression: 'cron(0 20 ? * MON *)', duration: '3h' },
        rotateImmediately: false,
        loaded: loadedRotation(saturdays),
      },
    ]);
  });

  it('should keep the number when the same time unit is chosen again', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(secretPageRoutes(rotatingSecret));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    const dialog = await openEditRotation(user);
    const timeUnit = within(dialog).getByRole('button', { name: /^Time unit / });
    const every = within(dialog).getByRole('spinbutton', { name: /^Every N / });
    const stored = (every as HTMLInputElement).value;
    expect(stored).not.toBe('');

    // Act
    await user.click(timeUnit);
    await user.click(await screen.findByRole('option', { selected: true }));

    // Assert
    expect(every).toHaveDisplayValue(stored);
  });

  it('should save a schedule in months for the last Friday of every third month', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      secretPageRoutes(rotatingSecret, { [`PUT ${ROTATION_URL}`]: { status: 204 } }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    const dialog = await openEditRotation(user);

    // Act
    await user.click(within(dialog).getByRole('button', { name: /^Time unit / }));
    await user.click(await screen.findByRole('option', { name: 'Months' }));
    const every = within(dialog).getByRole('spinbutton', { name: 'Every N months' });
    expect(every).toHaveValue(null);
    await user.type(every, '3');
    await user.click(within(dialog).getByRole('button', { name: /^Start day/ }));
    await user.click(await screen.findByRole('option', { name: 'Last' }));
    await user.click(within(dialog).getByRole('button', { name: /^Day of week/ }));
    await user.click(await screen.findByRole('option', { name: 'Friday' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Rotation configuration of secret ${SECRET_NAME} updated.`);
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([
      {
        rules: { scheduleExpression: 'cron(0 0 ? 1/3 FRIL *)', duration: '3h' },
        rotateImmediately: false,
        loaded: loadedRotation(rotatingSecret),
      },
    ]);
  });

  it('should turn rotation on again with the typed schedule when it was turned off meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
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
          read: `GET ${ROTATION_URL}`,
          save: `PUT ${ROTATION_URL}`,
          before: { rotation: createRotationSettings(rotatingSecret) },
          after: { rotation: createRotationSettings(elsewhere) },
        }),
      }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    const dialog = await openEditRotation(user);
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
    const dialog = await openEditRotation(user);

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([]);
  });

  describe('with the secret of a database', () => {
    const ADMIN_ARN = secretArn('admin');
    const OTHER_ARN = secretArn('other-admin');
    const LIST = {
      secrets: [SECRET_NAME, 'admin', 'other-admin'].map((n) => createSecretSummary(n)),
    };

    it('should store the secret that performs rotation, and say so before', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi(
        secretPageRoutes(rotatingSecret, {
          [`GET ${ROTATION_URL}`]: {
            body: { rotation: createRotationSettings(rotatingSecret, null) },
          },
          [`PUT ${ROTATION_URL}`]: { status: 204 },
          [SECRETS_LIST_URL]: { body: LIST },
        }),
      );
      renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
      const dialog = await openEditRotation(user);
      expect(within(dialog).getByRole('radio', { name: 'Single user' })).toBeChecked();

      // Act
      await user.click(within(dialog).getByRole('radio', { name: 'Alternating users' }));
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        within(dialog).getByText('Choose the secret that performs rotation.'),
      ).toBeInTheDocument();

      // Act
      await user.click(
        within(dialog).getByRole('button', { name: /Secret that performs rotation/ }),
      );
      expect(screen.queryByRole('option', { name: SECRET_NAME })).not.toBeInTheDocument();
      await user.click(await screen.findByRole('option', { name: 'admin' }));

      // Assert
      expect(
        within(dialog).getByText(/^Saving adds the key masterarn to the value of this secret\./),
      ).toBeInTheDocument();

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Rotation configuration of secret ${SECRET_NAME} updated.`);
      expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([
        {
          rotateImmediately: false,
          loaded: loadedRotation(rotatingSecret),
          strategy: { adminSecretArn: ADMIN_ARN, loaded: { versionId: 'v1-current' } },
        },
      ]);
    });

    it('should save a single user over another secret that was chosen meanwhile', async () => {
      // Arrange
      const user = userEvent.setup();
      const elsewhere = createRotationSettings(rotatingSecret, OTHER_ARN);
      const fetchMock = mockApi(
        secretPageRoutes(rotatingSecret, {
          [SECRETS_LIST_URL]: { body: LIST },
          ...changedElsewhere({
            read: `GET ${ROTATION_URL}`,
            save: `PUT ${ROTATION_URL}`,
            before: { rotation: createRotationSettings(rotatingSecret, ADMIN_ARN) },
            after: {
              rotation: {
                ...elsewhere,
                strategy: { adminSecretArn: OTHER_ARN, versionId: 'v2-elsewhere' },
              },
            },
          }),
        }),
      );
      renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
      const dialog = await openEditRotation(user);
      await user.click(within(dialog).getByRole('radio', { name: 'Single user' }));
      expect(within(dialog).getByText(/^Saving removes the key masterarn/)).toBeInTheDocument();

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await within(dialog).findByText(`Secret that performs rotation: ${OTHER_ARN}`),
      ).toBeInTheDocument();
      expect(within(dialog).getByRole('radio', { name: 'Single user' })).toBeChecked();

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText(`Rotation configuration of secret ${SECRET_NAME} updated.`);
      expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)[1]).toMatchObject({
        strategy: { adminSecretArn: null, loaded: { versionId: 'v2-elsewhere' } },
      });
    });
  });

  it('should show the other settings when the secret value cannot be read', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      secretPageRoutes(rotatingSecret, {
        [`GET ${ROTATION_URL}`]: {
          body: {
            rotation: {
              ...createRotationSettings(rotatingSecret),
              strategyError: 'The key is disabled.',
            },
          },
        },
      }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));

    // Act
    const dialog = await openEditRotation(user);

    // Assert
    expect(within(dialog).getByText(/could not be read: The key is disabled\./)).toBeVisible();
    expect(within(dialog).queryByText('Rotation strategy')).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Save' })).toBeEnabled();
  });

  it('should turn automatic rotation off through CancelRotateSecret', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      secretPageRoutes(rotatingSecret, { [`DELETE ${ROTATION_URL}`]: { status: 204 } }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    const dialog = await openEditRotation(user);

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

  it('should ask for a schedule and a function before it turns rotation on', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    const dialog = await openEditRotation(user);
    await user.click(within(dialog).getByRole('checkbox', { name: 'Automatic rotation' }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    expect(within(dialog).getByText('Enter a whole number.')).toBeInTheDocument();
    expect(within(dialog).getByText('Choose a Lambda rotation function.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([]);
  });

  it('should rotate at once by default when the save turns rotation on', async () => {
    // Arrange
    const user = userEvent.setup();
    const secret = createSecretDetail(SECRET_NAME);
    const fetchMock = mockApi(
      secretPageRoutes(secret, { [`PUT ${ROTATION_URL}`]: { status: 204 } }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    const dialog = await openEditRotation(user);
    await user.click(within(dialog).getByRole('checkbox', { name: 'Automatic rotation' }));
    expect(within(dialog).getByRole('checkbox', { name: /^Rotate immediately/ })).toBeChecked();
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Every N hours' }), '12');
    await user.type(within(dialog).getByRole('textbox', { name: /^Window duration/ }), '4h');
    await user.click(within(dialog).getByRole('button', { name: /^Lambda rotation function/ }));
    await user.click(await screen.findByRole('option', { name: ROTATION_FUNCTION.functionName }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Rotation configuration of secret ${SECRET_NAME} updated.`);
    expect(getRequestBodies(fetchMock, 'PUT', ROTATION_URL)).toEqual([
      {
        lambdaArn: ROTATION_FUNCTION.functionArn,
        rules: { scheduleExpression: 'rate(12 hours)', duration: '4h' },
        rotateImmediately: true,
        loaded: loadedRotation(secret),
      },
    ]);
  });

  it('should have no Info links in the dialog, which would cover the help panel', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(secretPageRoutes(rotatingSecret));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));

    // Act
    const dialog = await openEditRotation(user);

    // Assert
    expect(within(dialog).getByText('Rotation function')).toBeInTheDocument();
    expect(within(dialog).queryByText('Info')).toBeNull();
  });

  it('should not suggest to rotate at once for a secret that rotates already', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(secretPageRoutes(rotatingSecret));
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));

    // Act
    const dialog = await openEditRotation(user);

    // Assert
    expect(within(dialog).getByRole('checkbox', { name: /^Rotate immediately/ })).not.toBeChecked();
  });

  it('should rotate immediately after a confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      secretPageRoutes(rotatingSecret, { [`POST ${ROTATE_URL}`]: { status: 204 } }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));
    await user.click(await screen.findByRole('button', { name: 'Rotate secret immediately' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rotate secret' });
    expect(within(dialog).getByText('rate(10 days)')).toBeVisible();
    expect(within(dialog).getByText('Tue, December 1, 2026 at 09:00:00 UTC')).toBeVisible();

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Rotate' }));

    // Assert
    expect(await screen.findByText(`Rotating your secret ${SECRET_NAME}`)).toBeVisible();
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
    const dialog = await screen.findByRole('dialog', { name: 'Rotate secret' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Rotate' }));

    // Assert
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
  });

  it('should offer only the edit while rotation is off, also when the function stays set', async () => {
    // Arrange: CancelRotateSecret keeps the function, and RotateSecret would turn rotation on
    mockApi(
      secretPageRoutes({
        ...rotatingSecret,
        rotation: { ...rotatingSecret.rotation, enabled: false },
      }),
    );

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));

    // Assert
    expect(await screen.findByRole('button', { name: 'Edit rotation' })).toBeEnabled();
    expect(screen.queryByRole('button', { name: 'Rotate secret immediately' })).toBeNull();
    expect(valueOf('Rotation status')).toBe('Disabled');
    expect(valueOf('Lambda rotation function')).toBe(ROTATION_FUNCTION.functionName);
  });

  it('should show no window and "-" for the rest without a rotation', async () => {
    // Arrange
    mockApi(secretPageRoutes(createSecretDetail(SECRET_NAME)));

    // Act
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'rotation'));

    // Assert
    expect(await screen.findByText('Rotation status')).toBeInTheDocument();
    expect(valueOf('Rotation schedule')).toBe('-');
    expect(valueOf('Next rotation date (UTC)')).toBe('-');
    expect(valueOf('Lambda rotation function')).toBe('-');
    expect(screen.queryByText('Window duration')).not.toBeInTheDocument();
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
    expect(within(current).getByText('November 21, 2026 at 10:00:00')).toBeInTheDocument();
  });

  it('should find a version by its staging label', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      secretPageRoutes(createSecretDetail(SECRET_NAME), {
        [secretApiUrl(SECRET_NAME, '/versions')]: {
          body: {
            versions: [
              createSecretVersion('v-current'),
              createSecretVersion('v-previous', { stages: ['AWSPREVIOUS'] }),
            ],
          },
        },
      }),
    );
    renderApp(secretsManagerPaths.secret(SECRET_NAME, 'versions'));

    // Act
    await user.type(
      await screen.findByRole('searchbox', { name: 'Find secret versions' }),
      'previous',
    );

    // Assert
    await waitFor(() => expect(screen.queryByText('v-current')).toBeNull());
    expect(screen.getByText('v-previous')).toBeVisible();
  });
});
