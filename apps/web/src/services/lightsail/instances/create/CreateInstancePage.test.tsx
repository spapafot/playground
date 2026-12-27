import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { catalogRoutes, testInstance } from '../../lightsail-test-data';
import { testInstanceSnapshot, testKeyPair } from '../instances-test-data';

const INSTANCES_API = '/api/lightsail/instances';
const KEY_PAIRS_API = '/api/lightsail/key-pairs';
const PEM = '-----BEGIN RSA PRIVATE KEY-----\nMIIE\n-----END RSA PRIVATE KEY-----';
const CREATE_PATH = '/lightsail/instances/create';

const downloads: Array<{ fileName: string; blob: Blob }> = [];

function formRoutes(extra: Parameters<typeof mockApi>[0] = {}) {
  return {
    ...catalogRoutes,
    [INSTANCES_API]: { body: { instances: [] } },
    [KEY_PAIRS_API]: {
      body: { keyPairs: [testKeyPair({ name: 'LightsailDefaultKeyPair', isDefault: true })] },
    },
    [`POST ${INSTANCES_API}`]: (request: { body: unknown }) => ({
      status: 201,
      body: {
        instances: (request.body as { instanceNames: string[] }).instanceNames.map((name) =>
          testInstance({ name, state: 'pending' }),
        ),
      },
    }),
    ...extra,
  };
}

beforeEach(() => {
  downloads.length = 0;
  const blobs = new Map<string, Blob>();
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    const url = `blob:key-${blobs.size}`;
    blobs.set(url, blob as Blob);
    return url;
  };
  URL.revokeObjectURL = () => undefined;
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    const blob = blobs.get(this.getAttribute('href') ?? '');
    if (blob) downloads.push({ fileName: this.download, blob });
  });
});

afterEach(() => {
  // jsdom has no object URLs; the stubs above stand in for them in this file only
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('CreateInstancePage', () => {
  it('should show the captured sections with the emulator counts and defaults', async () => {
    // Arrange
    mockApi(formRoutes());

    // Act
    renderApp(CREATE_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Create an instance' }),
    ).toBeVisible();
    expect(
      await screen.findByText('You are creating this instance in Virginia, Zone A (us-east-1a)'),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: 'Linux apps' })).toBeChecked();
    // The platform counts of the catalog: 2 apps, 1 Windows and 2 operating systems
    expect(screen.getAllByText('2 blueprints')).toHaveLength(2);
    expect(screen.getByText('1 blueprint')).toBeVisible();
    expect(screen.getByRole('radio', { name: /^Wordpress/ })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Instance name' })).toHaveValue('Wordpress-1');
    expect(screen.getByRole('radio', { name: /\$5\s*USD per month/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Enable Automatic Snapshots' })).not.toBeChecked();
  });

  it('should create a memory-optimized instance and an IPv6-only one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(formRoutes());
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('radio', { name: /Linux operating system/ }));

    // Act
    await user.click(screen.getByRole('radio', { name: /^Memory-optimized/ }));
    expect(screen.getByRole('radio', { name: /^IPv6-only/ })).toBeDisabled();
    expect(screen.getByText('Memory-optimized plans have no IPv6-only size.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Create instance' }));

    // Assert
    await screen.findByRole('searchbox', { name: /Filter by name/ });
    expect(getRequestBodies(fetchMock, 'POST', INSTANCES_API)).toEqual([
      expect.objectContaining({ bundleId: 'm_large_1_0', automaticSnapshots: false }),
    ]);
  });

  it('should keep the size after a change to IPv6-only, and explain when an app needs IPv4', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(formRoutes());
    renderApp(CREATE_PATH);
    expect(
      await screen.findByText("Wordpress isn't compatible with an IPv6-only instance plan."),
    ).toBeVisible();
    expect(screen.getByRole('radio', { name: /^IPv6-only/ })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: /Linux operating system/ }));
    await user.click(screen.getByRole('radio', { name: /\$7/ }));

    // Act
    await user.click(screen.getByRole('radio', { name: /^IPv6-only/ }));
    expect(screen.getByRole('radio', { name: /\$5\s*USD per month/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Create instance' }));

    // Assert
    await screen.findByRole('searchbox', { name: /Filter by name/ });
    expect(getRequestBodies(fetchMock, 'POST', INSTANCES_API)).toEqual([
      expect.objectContaining({ bundleId: 'micro_ipv6_3_0' }),
    ]);
  });

  it('should disable Windows sizes below the blueprint minimum', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(formRoutes());
    renderApp(CREATE_PATH);

    // Act
    await user.click(await screen.findByRole('radio', { name: /Microsoft Windows/ }));

    // Assert
    expect(screen.getByRole('textbox', { name: 'Instance name' })).toHaveValue(
      'Windows_Server_2022-1',
    );
    const nano = screen.getByRole('radio', { name: /\$9\.50/ });
    expect(nano).toBeDisabled();
    expect(screen.getByText('Not available for selected blueprint')).toBeVisible();
    expect(screen.getByRole('radio', { name: /\$14/ })).toBeChecked();
    expect(screen.queryByRole('radio', { name: /\$5\s/ })).not.toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'Enable Automatic Snapshots' })).toBeDisabled();
  });

  it('should create several instances with tags, snapshots and a launch script', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(formRoutes());
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('radio', { name: /Linux operating system/ }));
    await user.click(screen.getByRole('radio', { name: /^Ubuntu 24 04/ }));
    await user.click(screen.getByRole('radio', { name: /\$7/ }));
    const name = screen.getByRole('textbox', { name: 'Instance name' });
    await user.clear(name);
    await user.type(name, 'web-1');
    const count = screen.getByRole('spinbutton', { name: 'Number of instances to create' });
    await user.clear(count);
    await user.type(count, '2');
    await user.click(screen.getByRole('checkbox', { name: 'Enable Automatic Snapshots' }));
    await user.click(screen.getByRole('button', { name: /Snapshot time/ }));
    await user.click(await screen.findByRole('option', { name: '22:00 UTC' }));
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'env');
    await user.click(screen.getByRole('button', { name: 'Add launch script' }));
    await user.type(screen.getByRole('textbox', { name: 'Launch script' }), 'echo hi');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create instance' }));

    // Assert
    expect(await screen.findByText('Created 2 instances: web-1, web-2.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', INSTANCES_API)).toEqual([
      {
        instanceNames: ['web-1', 'web-2'],
        availabilityZone: 'us-east-1a',
        bundleId: 'micro_3_0',
        blueprintId: 'ubuntu_24_04',
        userData: 'echo hi',
        tags: [{ key: 'env' }],
        automaticSnapshots: true,
        snapshotTimeOfDay: '22:00',
      },
    ]);
    expect(await screen.findByRole('searchbox', { name: /Filter by name/ })).toBeVisible();
  });

  it('should refuse a name that is already taken', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(
      formRoutes({
        [INSTANCES_API]: { body: { instances: [testInstance({ name: 'Wordpress-1' })] } },
      }),
    );
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'Instance name' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create instance' }));

    // Assert
    expect(await screen.findByText('An instance named Wordpress-1 already exists.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', INSTANCES_API)).toHaveLength(0);
  });

  it('should create a custom key, download it and select it for the instance', async () => {
    // Arrange
    const user = userEvent.setup();
    const created = testKeyPair({ name: 'lc-ls-deploy' });
    const fetchMock = mockApi(
      formRoutes({
        [`POST ${KEY_PAIRS_API}`]: { status: 201, body: { keyPair: created, privateKey: PEM } },
      }),
    );
    renderApp(CREATE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Create custom key' }));
    const dialog = await screen.findByRole('dialog', { name: 'Create custom key' });
    await user.type(within(dialog).getByRole('textbox', { name: 'Key pair name' }), 'lc-ls-deploy');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Create key pair' }));

    // Assert
    expect(
      await screen.findByText(/downloaded its private key as lc-ls-deploy\.pem/),
    ).toBeVisible();
    expect(downloads.map((download) => download.fileName)).toEqual(['lc-ls-deploy.pem']);
    expect(await downloads[0]?.blob.text()).toBe(PEM);
    expect(getRequestBodies(fetchMock, 'POST', INSTANCES_API)).toHaveLength(0);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create instance' }));

    // Assert
    await screen.findByText('Created the instance Wordpress-1.');
    expect(getRequestBodies(fetchMock, 'POST', INSTANCES_API)[0]).toMatchObject({
      keyPairName: 'lc-ls-deploy',
    });
  });

  it('should create an instance from a snapshot with a size that holds it', async () => {
    // Arrange
    const user = userEvent.setup();
    const snapshot = testInstanceSnapshot({ sizeInGb: 40 });
    const fetchMock = mockApi(
      formRoutes({
        [`/api/lightsail/instance-snapshots/${snapshot.name}`]: {
          body: { instanceSnapshot: snapshot },
        },
      }),
    );
    renderApp(`${CREATE_PATH}?snapshot=${snapshot.name}`);

    // Assert
    expect(await screen.findByRole('heading', { name: 'Instance snapshot' })).toBeVisible();
    expect(screen.getByText(snapshot.name)).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: /Pick your instance image/ }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /\$5\s/ })).toBeDisabled();
    expect(screen.getByText('Not available for selected snapshot')).toBeVisible();

    // Act
    await user.click(screen.getByRole('button', { name: 'Create instance' }));

    // Assert
    await screen.findByText('Created the instance Ubuntu_24_04-1.');
    expect(getRequestBodies(fetchMock, 'POST', INSTANCES_API)).toEqual([
      {
        instanceNames: ['Ubuntu_24_04-1'],
        availabilityZone: 'us-east-1a',
        bundleId: 'micro_3_0',
        instanceSnapshotName: snapshot.name,
        tags: [],
        automaticSnapshots: false,
      },
    ]);
  });

  it.each([
    ['an IPv6-only', 'nano_ipv6_3_0', 20],
    ['a memory-optimized', 'm_large_1_0', 160],
  ])(
    'should start with the plan of %s source of the snapshot',
    async (_case, bundleId, sizeInGb) => {
      // Arrange
      const user = userEvent.setup();
      const snapshot = testInstanceSnapshot({ fromBundleId: bundleId, sizeInGb });
      const fetchMock = mockApi(
        formRoutes({
          [`/api/lightsail/instance-snapshots/${snapshot.name}`]: {
            body: { instanceSnapshot: snapshot },
          },
        }),
      );
      renderApp(`${CREATE_PATH}?snapshot=${snapshot.name}`);
      await screen.findByRole('heading', { name: 'Instance snapshot' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Create instance' }));

      // Assert
      await screen.findByText('Created the instance Ubuntu_24_04-1.');
      expect(getRequestBodies(fetchMock, 'POST', INSTANCES_API)).toMatchObject([{ bundleId }]);
    },
  );

  it('should show the API error and stay on the form', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(
      formRoutes({
        [`POST ${INSTANCES_API}`]: {
          status: 409,
          body: errorBody(
            'InvalidInputException',
            "an instance named 'Wordpress-1' already exists",
          ),
        },
      }),
    );
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'Instance name' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create instance' }));

    // Assert
    expect(await screen.findByText("an instance named 'Wordpress-1' already exists")).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Create an instance' })).toBeVisible();
  });
});
