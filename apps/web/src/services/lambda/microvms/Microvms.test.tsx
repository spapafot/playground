import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  refuseOnceAsChanged,
  renderApp,
} from '../../../test/test-utils';
import { ACCOUNT_ID, roleArn } from '../lambda-test-data';
import type {
  BaseImage,
  MicrovmDetail,
  MicrovmImageDetail,
  MicrovmImageVersion,
  MicrovmImageVersionDetail,
} from './microvms-api';

const IMAGE = 'greeter';
const IMAGES_URL = '/api/lambda/microvm-images';
const IMAGE_URL = `${IMAGES_URL}/${IMAGE}`;
const IMAGE_ARN = `arn:aws:lambda:us-east-1:${ACCOUNT_ID}:microvm-image:${IMAGE}`;
const BASE_IMAGE_ARN = 'arn:aws:lambda:us-east-1:aws:microvm-image:al2023-1';
const BUILD_ROLE = roleArn('greeter-build');
const MICROVM_ID = 'microvm-00000000-0000-0000-0000-000000000001';
const MICROVM_URL = `/api/lambda/microvms/${MICROVM_ID}`;
const ENDPOINT = 'https://127.0.0.1:10501';

const baseImages: BaseImage[] = [
  {
    name: 'al2023-1',
    arn: BASE_IMAGE_ARN,
    versions: [
      { version: '1', status: 'AVAILABLE', architectures: ['ARM_64'] },
      { version: '0', status: 'AVAILABLE', architectures: ['ARM_64'] },
    ],
  },
];

function version(number: string, changes: Partial<MicrovmImageVersion> = {}): MicrovmImageVersion {
  return {
    version: number,
    state: 'SUCCESSFUL',
    status: 'ACTIVE',
    stateReason: null,
    description: null,
    baseImageArn: BASE_IMAGE_ARN,
    baseImageVersion: '1',
    buildRoleArn: BUILD_ROLE,
    codeUri: 's3://code/greeter.zip',
    networkConnectorArn: null,
    architectures: ['ARM_64'],
    minimumMemoryInMiB: null,
    allOsCapabilities: false,
    kmsKeyArn: null,
    environment: { GREETING: 'hi' },
    createdAt: '2026-12-18T08:00:00.000Z',
    updatedAt: null,
    ...changes,
  };
}

const image: MicrovmImageDetail = {
  name: IMAGE,
  arn: IMAGE_ARN,
  state: 'UPDATED',
  latestActiveVersion: '2.0',
  latestFailedVersion: null,
  createdAt: '2026-12-18T08:00:00.000Z',
  updatedAt: '2026-12-18T09:00:00.000Z',
  versions: [version('2.0', { description: 'Second' }), version('1.0')],
};
const microvm: MicrovmDetail = {
  id: MICROVM_ID,
  state: 'RUNNING',
  imageArn: IMAGE_ARN,
  imageName: IMAGE,
  imageVersion: '2.0',
  startedAt: '2026-12-18T09:10:00.000Z',
  terminatedAt: null,
  url: ENDPOINT,
  stateReason: null,
  executionRoleArn: null,
  maximumDurationInSeconds: 28_800,
  idlePolicy: null,
  ingressNetworkConnectors: [
    'arn:aws:lambda:us-east-1:aws:network-connector:aws-network-connector:HTTP_INGRESS',
    'arn:aws:lambda:us-east-1:aws:network-connector:aws-network-connector:SHELL_INGRESS',
  ],
  networkConnectorArn: null,
};
const SHARED_ROUTES = {
  '/api/lambda/microvm-base-images': { body: { baseImages } },
  '/api/iam/roles': { body: { roles: [{ roleName: 'greeter-build', arn: BUILD_ROLE }] } },
  '/api/lambda/s3-buckets': { body: { buckets: [] } },
  [IMAGES_URL]: { body: { images: [image] } },
  [IMAGE_URL]: { body: { image } },
  [`/api/lambda/resource-tags/${encodeURIComponent(IMAGE_ARN)}`]: { body: { tags: {} } },
};

describe('MicroVM images', () => {
  it('should list the images and delete the selected one', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [IMAGES_URL]: () => ({ body: { images: isDeleted ? [] : [image] } }),
      [`DELETE ${IMAGE_URL}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/lambda/microvm-images');
    expect(await screen.findByRole('link', { name: IMAGE })).toBeVisible();
    expect(screen.getByText('2.0')).toBeVisible();

    // Act
    await user.click(screen.getByRole('radio', { name: `Select ${IMAGE}` }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete MicroVM image' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`The MicroVM image ${IMAGE} was deleted.`)).toBeVisible();
    expect(await screen.findByText('No MicroVM images')).toBeVisible();
  });

  it('should refuse an empty form and create an image with a new build role', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [`POST ${IMAGES_URL}`]: { status: 201, body: { image } },
    });
    renderApp('/lambda/microvm-images/create');
    const submit = await screen.findByRole('button', { name: 'Create image' });

    // Act
    await user.click(submit);
    const baseImageError = await screen.findByText('Choose a base image.');
    await user.type(screen.getByRole('textbox', { name: 'Name' }), IMAGE);
    await user.click(screen.getByRole('button', { name: /^(?!.*version).*Base image/ }));
    await user.click(await screen.findByRole('option', { name: /al2023-1/ }));
    await user.type(
      screen.getByRole('textbox', { name: 'Code location' }),
      's3://code/greeter.zip',
    );
    await user.click(screen.getByRole('checkbox', { name: /Additional OS capabilities/ }));
    await user.click(submit);

    // Assert
    expect(baseImageError).not.toBeInTheDocument();
    expect(
      await screen.findByText(
        `The MicroVM image ${IMAGE} was created. Its first version is building.`,
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', IMAGES_URL)).toEqual([
      {
        name: IMAGE,
        baseImageArn: BASE_IMAGE_ARN,
        codeUri: 's3://code/greeter.zip',
        environment: {},
        allOsCapabilities: true,
        buildRole: { type: 'create' },
        tags: {},
      },
    ]);
  });

  it('should send only the tags of the user and show a refused save in the dialog', async () => {
    // Arrange
    const user = userEvent.setup();
    const tagsUrl = `/api/lambda/resource-tags/${encodeURIComponent(IMAGE_ARN)}`;
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [tagsUrl]: { body: { tags: { team: 'vm', 'aws:x': '1' } } },
      [`PUT ${tagsUrl}`]: {
        status: 400,
        body: errorBody('ValidationException', 'The tag is not valid.'),
      },
    });
    renderApp(`/lambda/microvm-images/${IMAGE}?tab=tags`);
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));

    // Act
    await user.type(screen.getByRole('textbox', { name: /value/i }), '2');
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await expectErrorInDialog('Manage tags', {
      header: 'Failed to update the tags',
      message: 'The tag is not valid.',
    });
    expect(getRequestBodies(fetchMock, 'PUT', tagsUrl)).toEqual([
      { tags: { team: 'vm2' }, loaded: { team: 'vm' } },
    ]);
  });

  it('should deactivate the selected version of an image', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [`PUT ${IMAGE_URL}/versions/1.0`]: { status: 204 },
    });
    renderApp('/lambda/microvm-images/greeter');

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Select version 1.0' }));
    await user.click(screen.getByRole('button', { name: 'Deactivate' }));

    // Assert
    expect(await screen.findByText('Version 1.0 was deactivated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', `${IMAGE_URL}/versions/1.0`)).toEqual([
      { status: 'INACTIVE' },
    ]);
  });

  it('should build a new version from the settings of the newest one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...SHARED_ROUTES, [`PUT ${IMAGE_URL}`]: { status: 204 } });
    renderApp('/lambda/microvm-images/greeter/update');
    const description = await screen.findByRole('textbox', { name: 'Description' });

    // Act
    await user.clear(description);
    await user.type(description, 'Third');
    await user.click(screen.getByRole('button', { name: 'Build new version' }));

    // Assert
    expect(await screen.findByText(`A new version of ${IMAGE} is building.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', IMAGE_URL)).toEqual([
      {
        description: 'Third',
        baseImageArn: BASE_IMAGE_ARN,
        baseImageVersion: '1',
        codeUri: 's3://code/greeter.zip',
        environment: { GREETING: 'hi' },
        allOsCapabilities: false,
        buildRoleArn: BUILD_ROLE,
        loaded: { latestVersion: '2.0' },
      },
    ]);
  });

  it('should keep the form when a newer version exists, then build another one', async () => {
    // Arrange
    const user = userEvent.setup();
    let current = image;
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      [IMAGE_URL]: () => ({ body: { image: current } }),
      [`PUT ${IMAGE_URL}`]: refuseOnceAsChanged(
        () => {
          current = { ...image, versions: [version('3.0'), ...image.versions] };
        },
        { status: 204 },
      ),
    });
    renderApp('/lambda/microvm-images/greeter/update');
    const description = await screen.findByRole('textbox', { name: 'Description' });
    await user.clear(description);
    await user.type(description, 'Mine');

    // Act
    await user.click(screen.getByRole('button', { name: 'Build new version' }));
    expect(
      await screen.findByText(`The latest version of ${IMAGE} changed since you opened this page`),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: '3.0' })).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Description' })).toHaveValue('Mine');
    await user.click(screen.getByRole('button', { name: 'Build new version' }));

    // Assert
    expect(await screen.findByText(`A new version of ${IMAGE} is building.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', IMAGE_URL)).toMatchObject([
      { description: 'Mine', loaded: { latestVersion: '2.0' } },
      { description: 'Mine', loaded: { latestVersion: '3.0' } },
    ]);
  });

  it('should show the settings and builds of a version', async () => {
    // Arrange
    const detail: MicrovmImageVersionDetail = {
      ...version('1.0', { minimumMemoryInMiB: 4096 }),
      builds: [
        {
          buildId: 'build-1',
          state: 'SUCCESSFUL',
          stateReason: null,
          architecture: 'ARM_64',
          chipset: 'GRAVITON',
          chipsetGeneration: '3',
          createdAt: null,
        },
      ],
    };
    mockApi({ [`${IMAGE_URL}/versions/1.0`]: { body: { version: detail } } });

    // Act
    renderApp('/lambda/microvm-images/greeter/versions/1.0');

    // Assert
    expect(await screen.findByText('Graviton 3')).toBeVisible();
    expect(screen.getByText('4096 MiB')).toBeVisible();
    expect(screen.getByText('al2023-1 (version 1)')).toBeVisible();
    expect(screen.getByText('GREETING')).toBeVisible();
  });
});

describe('Missing MicroVM resources', () => {
  it.each([
    ['/lambda/microvm-images/gone', 'MicroVM image not found'],
    ['/lambda/microvm-images/gone/update', 'MicroVM image not found'],
    ['/lambda/microvm-images/gone/versions/1.0', 'Image version not found'],
    [`/lambda/microvms/${MICROVM_ID}`, 'MicroVM not found'],
  ])('should show %s as not found', async (path, title) => {
    // Arrange: an unmocked route answers 404
    mockApi(SHARED_ROUTES);

    // Act
    renderApp(path);

    // Assert
    expect(await screen.findByText(title)).toBeVisible();
  });
});

describe('MicroVMs', () => {
  it('should run a MicroVM of the chosen image with shell access and an idle policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      ['POST /api/lambda/microvms']: { status: 201, body: { microvm } },
      [MICROVM_URL]: { body: { microvm } },
    });
    renderApp('/lambda/microvms/run?image=greeter');
    await screen.findByText(IMAGE);

    // Act
    await user.click(screen.getByRole('checkbox', { name: /Shell access/ }));
    await user.click(screen.getByRole('checkbox', { name: /Suspend when idle/ }));
    await user.click(screen.getByRole('button', { name: 'Run MicroVM' }));

    // Assert
    expect(await screen.findByText(`The MicroVM ${MICROVM_ID} is starting.`)).toBeVisible();
    expect(await screen.findByRole('heading', { name: MICROVM_ID, level: 1 })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', '/api/lambda/microvms')).toEqual([
      {
        imageName: IMAGE,
        idlePolicy: {
          maxIdleDurationSeconds: 300,
          suspendedDurationSeconds: 3600,
          autoResumeEnabled: true,
        },
        shellAccess: true,
      },
    ]);
  });

  it('should offer the network connectors that serve MicroVMs', async () => {
    // Arrange
    const user = userEvent.setup();
    const connectorArn = `arn:aws:lambda:us-east-1:${ACCOUNT_ID}:network-connector:nc-1`;
    const fetchMock = mockApi({
      ...SHARED_ROUTES,
      '/api/lambda/network-connectors?serves=MicroVm': {
        body: {
          networkConnectors: [
            {
              name: 'egress',
              arn: connectorArn,
              id: 'nc-1',
              type: 'VPC_EGRESS',
              state: 'ACTIVE',
              latestVersion: 1,
              lastModified: null,
            },
          ],
        },
      },
      ['POST /api/lambda/microvms']: { status: 201, body: { microvm } },
      [MICROVM_URL]: { body: { microvm } },
    });
    renderApp('/lambda/microvms/run?image=greeter');
    await screen.findByText(IMAGE);

    // Act
    await user.click(screen.getByRole('button', { name: /Outbound network/ }));
    await user.click(await screen.findByRole('option', { name: /^egress/ }));
    await user.click(screen.getByRole('button', { name: 'Run MicroVM' }));

    // Assert
    expect(await screen.findByText(`The MicroVM ${MICROVM_ID} is starting.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', '/api/lambda/microvms')).toEqual([
      expect.objectContaining({ networkConnectorArn: connectorArn }),
    ]);
  });

  it('should create an auth token for one port and show how to send it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [MICROVM_URL]: { body: { microvm } },
      [`POST ${MICROVM_URL}/auth-tokens`]: {
        status: 201,
        body: { headers: { 'X-aws-proxy-auth': 'secret-token' } },
      },
    });
    renderApp(`/lambda/microvms/${MICROVM_ID}`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create auth token' }));
    const dialog = screen.getByRole('dialog', { name: 'Create auth token' });
    await user.type(within(dialog).getByRole('spinbutton', { name: 'Port' }), '8080');
    await user.click(within(dialog).getByRole('button', { name: 'Create token' }));

    // Assert
    expect(await within(dialog).findByText('X-aws-proxy-auth')).toBeVisible();
    expect(within(dialog).getByLabelText('Example command')).toHaveTextContent(
      `-H 'X-aws-proxy-auth: secret-token' ${ENDPOINT}/`,
    );
    expect(getRequestBodies(fetchMock, 'POST', `${MICROVM_URL}/auth-tokens`)).toEqual([
      { expirationInMinutes: 15, port: 8080 },
    ]);
  });

  it('should terminate a MicroVM after a confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/lambda/microvms': { body: { microvms: [microvm] } },
      [`POST ${MICROVM_URL}/state`]: { status: 204 },
    });
    renderApp('/lambda/microvms');

    // Act
    await user.click(await screen.findByRole('radio', { name: `Select ${MICROVM_ID}` }));
    await user.click(screen.getByRole('button', { name: 'Terminate' }));
    const dialog = screen.getByRole('dialog', { name: 'Terminate MicroVM' });
    await user.click(within(dialog).getByRole('button', { name: 'Terminate' }));

    // Assert
    expect(await screen.findByText(`The MicroVM ${MICROVM_ID} is terminating.`)).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', `${MICROVM_URL}/state`)).toEqual([
      { action: 'terminate' },
    ]);
  });
});
