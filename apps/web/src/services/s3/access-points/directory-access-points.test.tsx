import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { AccessPointDetail } from './access-points-types';

const BUCKET = 'demo--use1-az4--x-s3';
const NAME = 'logs--use1-az4--xa-s3';
const ACCESS_POINT: AccessPointDetail = {
  name: NAME,
  bucket: BUCKET,
  bucketAccountId: '000000000000',
  networkOrigin: 'Internet',
  vpcId: null,
  alias: NAME,
  arn: `arn:aws:s3express:us-east-1:000000000000:accesspoint/${NAME}`,
  bucketType: 'directory',
  creationDate: '2026-12-01T10:00:00.000Z',
  publicAccessBlock: {
    blockPublicAcls: true,
    ignorePublicAcls: true,
    blockPublicPolicy: true,
    restrictPublicBuckets: true,
  },
  policy: null,
  isPolicyPublic: false,
  tags: {},
  scope: { prefixes: ['logs/*'], permissions: ['GetObject'] },
};
const GENERAL_ACCESS_POINT: AccessPointDetail = {
  ...ACCESS_POINT,
  name: 'general-ap',
  bucket: 'demo-bucket',
  arn: 'arn:aws:s3:us-east-1:000000000000:accesspoint/general-ap',
  bucketType: 'general-purpose',
  scope: null,
};
const LIST_PATH = '/api/s3/access-points';
const DETAIL_PATH = `${LIST_PATH}/${NAME}`;
const DIRECTORY_BUCKETS_ROUTE = {
  body: {
    buckets: [
      {
        name: BUCKET,
        arn: `arn:aws:s3express:us-east-1:000000000000:bucket/${BUCKET}`,
        region: 'us-east-1',
        availabilityZoneId: 'use1-az4',
        creationDate: null,
      },
    ],
  },
};

describe('Access points for directory buckets', () => {
  it('should keep each kind of access point on its own list', async () => {
    mockApi({ [LIST_PATH]: { body: { accessPoints: [ACCESS_POINT, GENERAL_ACCESS_POINT] } } });
    renderApp('/s3/directory-ap');

    expect(await screen.findByRole('link', { name: NAME })).toHaveAttribute(
      'href',
      `/s3/directory-ap/${NAME}`,
    );
    expect(screen.queryByRole('link', { name: 'general-ap' })).not.toBeInTheDocument();
  });

  it('should leave directory access points off the general Access Points list', async () => {
    mockApi({ [LIST_PATH]: { body: { accessPoints: [ACCESS_POINT, GENERAL_ACCESS_POINT] } } });
    renderApp('/s3/ap');

    expect(await screen.findByRole('link', { name: 'general-ap' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: NAME })).not.toBeInTheDocument();
  });

  it('should create an access point named after the zone of its bucket, with a scope', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/s3/directory-buckets': DIRECTORY_BUCKETS_ROUTE,
      [`POST ${LIST_PATH}`]: { status: 201, body: { accessPoint: ACCESS_POINT } },
      [LIST_PATH]: { body: { accessPoints: [ACCESS_POINT] } },
    });
    renderApp(`/s3/directory-ap/create?bucket=${BUCKET}`);

    await user.type(await screen.findByRole('textbox', { name: 'Base name' }), 'logs');
    expect(await screen.findByText(`Full access point name: ${NAME}`)).toBeInTheDocument();
    await user.click(
      screen.getByRole('radio', {
        name: /^Limit the scope of this access point using prefixes or permissions/,
      }),
    );
    await user.click(screen.getByRole('button', { name: 'Add prefix' }));
    await user.type(screen.getByRole('textbox', { name: 'Prefix 1' }), 'logs/*');
    await user.click(
      screen.getByRole('button', { name: 'Create access point for directory bucket' }),
    );

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([
        expect.objectContaining({
          name: NAME,
          bucket: BUCKET,
          scope: { prefixes: ['logs/*'], permissions: [] },
        }),
      ]);
    });
  });

  it('should not send a limited scope without prefixes or permissions', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ '/api/s3/directory-buckets': DIRECTORY_BUCKETS_ROUTE });
    renderApp(`/s3/directory-ap/create?bucket=${BUCKET}`);

    await user.type(await screen.findByRole('textbox', { name: 'Base name' }), 'logs');
    await user.click(
      screen.getByRole('radio', {
        name: /^Limit the scope of this access point using prefixes or permissions/,
      }),
    );
    await user.click(
      screen.getByRole('button', { name: 'Create access point for directory bucket' }),
    );

    expect(
      await screen.findByText(
        'Add a prefix or choose a permission, or apply access to the entire bucket.',
      ),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([]);
  });

  it('should show the scope and save it without the removed prefix', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [DETAIL_PATH]: { body: { accessPoint: ACCESS_POINT } },
      [`PUT ${DETAIL_PATH}/scope`]: { status: 204 },
    });
    renderApp(`/s3/directory-ap/${NAME}?tab=permissions`);

    expect(await screen.findByText('logs/*')).toBeInTheDocument();
    expect(screen.queryByText('Block Public Access settings for this Access Point')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Edit access point scope' }));
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', `${DETAIL_PATH}/scope`)).toEqual([
        {
          prefixes: [],
          permissions: ['GetObject'],
          loaded: { prefixes: ['logs/*'], permissions: ['GetObject'] },
        },
      ]);
    });
  });

  it('should list the access points of a directory bucket on its tab', async () => {
    mockApi({
      [`/api/s3/directory-buckets/${BUCKET}`]: {
        body: {
          bucket: {
            ...DIRECTORY_BUCKETS_ROUTE.body.buckets[0],
            encryption: { type: 'AES256', kmsKeyId: null },
            policy: null,
            tags: {},
          },
        },
      },
      [`${LIST_PATH}?bucket=${BUCKET}`]: { body: { accessPoints: [ACCESS_POINT] } },
    });
    renderApp(`/s3/directory-buckets/${BUCKET}?tab=access-points`);

    expect(await screen.findByRole('link', { name: NAME })).toHaveAttribute(
      'href',
      `/s3/directory-ap/${NAME}`,
    );
  });
});
