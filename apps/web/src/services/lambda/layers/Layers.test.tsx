import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  ACCOUNT_ID,
  createFunctionDetail,
  functionApiUrl,
  functionPageRoutes,
} from '../lambda-test-data';
import type { LayerVersion } from './layers-api';

const FUNCTION_NAME = 'orders-api';
const FUNCTION_PATH = `/lambda/functions/${FUNCTION_NAME}`;
const LAYERS_URL = '/api/lambda/layers';
const VERSIONS_URL = `${LAYERS_URL}/shared/versions`;
const CONFIGURATION_URL = functionApiUrl(FUNCTION_NAME, '/configuration');
const layerArn = (version: number) =>
  `arn:aws:lambda:us-east-1:${ACCOUNT_ID}:layer:shared:${version}`;

function createLayerVersion(version: number): LayerVersion {
  return {
    layerName: 'shared',
    version,
    layerVersionArn: layerArn(version),
    description: `Build ${version}`,
    createdDate: '2026-11-14T10:00:00.000Z',
    compatibleRuntimes: ['nodejs22.x'],
    compatibleArchitectures: ['x86_64'],
    licenseInfo: '',
  };
}

const versions = [createLayerVersion(2), createLayerVersion(1)];
const layerRoutes = {
  [LAYERS_URL]: { body: { layers: [versions[0]] } },
  [VERSIONS_URL]: { body: { layerVersions: versions } },
  [`${VERSIONS_URL}/2`]: {
    body: {
      layerVersion: {
        ...versions[0],
        codeSize: 2048,
        codeSha256: 'hash',
        functionNames: [FUNCTION_NAME],
      },
    },
  },
};

describe('Layer pages', () => {
  it('should open the newest version from the address of the layer', async () => {
    // Arrange
    mockApi(layerRoutes);

    // Act
    renderApp('/lambda/layers/shared');

    // Assert
    expect(await screen.findByRole('heading', { name: 'shared', level: 1 })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Create version' })).toBeEnabled();
  });

  it('should show a missing layer version as not found, without its actions', async () => {
    // Arrange: an unmocked route answers 404
    mockApi({});

    // Act
    renderApp('/lambda/layers/gone/versions/3');

    // Assert
    expect(await screen.findByText('Layer version not found')).toBeVisible();
    expect(screen.getByText(/The layer version gone:3 does not exist/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Create version' })).not.toBeInTheDocument();
  });

  it('should list each layer with its latest version', async () => {
    mockApi(layerRoutes);

    renderApp('/lambda/layers');

    expect(await screen.findByRole('link', { name: 'shared' })).toHaveAttribute(
      'href',
      '/lambda/layers/shared/versions/2',
    );
    expect(screen.getByText('Node.js 22.x')).toBeVisible();
  });

  it('should create a layer from Amazon S3 and open its first version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...layerRoutes,
      [`POST ${LAYERS_URL}`]: { status: 201, body: { layerVersion: versions[0] } },
    });
    renderApp('/lambda/layers/create');

    // Act
    await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'shared');
    await user.click(screen.getByRole('radio', { name: 'Upload a file from Amazon S3' }));
    await user.type(
      screen.getByRole('textbox', { name: 'Amazon S3 link URL' }),
      's3://code-bucket/layer.zip',
    );
    await user.click(screen.getByRole('checkbox', { name: /x86_64/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Successfully created layer shared version 2.')).toBeVisible();
    expect(await screen.findByText('Version details')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LAYERS_URL)).toEqual([
      {
        layerName: 'shared',
        description: '',
        licenseInfo: '',
        compatibleRuntimes: [],
        compatibleArchitectures: ['x86_64'],
        content: { s3Bucket: 'code-bucket', s3Key: 'layer.zip' },
      },
    ]);
  });

  it('should show a version, offer its download and delete it', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ ...layerRoutes, [`DELETE ${VERSIONS_URL}/2`]: { status: 204 } });
    renderApp('/lambda/layers/shared/versions/2');
    expect(await screen.findByText('2.0 kB')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Download' })).toHaveAttribute(
      'href',
      `${VERSIONS_URL}/2/package`,
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete layer version' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('The layer version shared 2 was deleted.')).toBeVisible();
    expect(await screen.findByRole('heading', { level: 1, name: /Layers/ })).toBeVisible();
  });
});

describe('Function layers', () => {
  const detail = createFunctionDetail(FUNCTION_NAME, {
    layers: [
      { arn: layerArn(1), codeSize: 10 },
      { arn: `${layerArn(1)}0`, codeSize: 10 },
    ],
  });
  const routes = {
    ...functionPageRoutes(detail),
    ...layerRoutes,
    [`PATCH ${CONFIGURATION_URL}`]: { body: { function: detail } },
  };

  it('should send only the added layer', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    renderApp(`${FUNCTION_PATH}/add/layer`);

    // Act
    await user.click(await screen.findByRole('button', { name: /^Custom layers/ }));
    await user.click(await screen.findByRole('option', { name: /shared/ }));
    await user.click(screen.getByRole('button', { name: /^Version/ }));
    await user.click(await screen.findByRole('option', { name: /^2/ }));
    await user.click(screen.getByRole('button', { name: 'Add' }));

    // Assert
    expect(
      await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', CONFIGURATION_URL)).toEqual([
      { addedLayer: layerArn(2) },
    ]);
  });

  it('should refuse a layer version the function already has', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi(routes);
    renderApp(`${FUNCTION_PATH}/add/layer`);

    // Act
    await user.click(await screen.findByRole('radio', { name: 'Specify an ARN' }));
    await user.type(screen.getByRole('textbox', { name: 'Layer version ARN' }), layerArn(1));
    await user.click(screen.getByRole('button', { name: 'Add' }));

    // Assert
    expect(screen.getByText('The function already has this layer version.')).toBeVisible();
  });

  it('should save a new order and leave out a removed layer', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(routes);
    renderApp(`${FUNCTION_PATH}/edit/layers`);

    // Act
    await user.click(await screen.findByRole('button', { name: `Move ${layerArn(1)} later` }));
    await user.click(screen.getByRole('button', { name: `Remove ${layerArn(1)}` }));
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`);
    expect(getRequestBodies(fetchMock, 'PATCH', CONFIGURATION_URL)).toEqual([
      { layers: [`${layerArn(1)}0`], loaded: { layers: detail.layers } },
    ]);
  });

  it('should keep the new order when the layers changed elsewhere, then save over them', async () => {
    // Arrange
    const user = userEvent.setup();
    const newLayers = [{ arn: layerArn(3), codeSize: 10 }];
    const fetchMock = mockApi({
      ...routes,
      ...changedElsewhere({
        read: functionApiUrl(FUNCTION_NAME),
        save: `PATCH ${CONFIGURATION_URL}`,
        before: { function: detail },
        after: { function: { ...detail, layers: newLayers } },
        saved: { body: { function: detail } },
      }),
    });
    renderApp(`${FUNCTION_PATH}/edit/layers`);
    await user.click(await screen.findByRole('button', { name: `Remove ${layerArn(1)}` }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('The layers of the function changed since you opened this page'),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: `Remove ${layerArn(1)}` })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    await screen.findByText(`Successfully updated the function ${FUNCTION_NAME}.`);
    expect(getRequestBodies(fetchMock, 'PATCH', CONFIGURATION_URL)).toEqual([
      { layers: [`${layerArn(1)}0`], loaded: { layers: detail.layers } },
      { layers: [`${layerArn(1)}0`], loaded: { layers: newLayers } },
    ]);
  });
});
