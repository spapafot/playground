import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { AccessPointDetail } from './access-points-types';

const ACCESS_POINT: AccessPointDetail = {
  name: 'demo-ap',
  bucket: 'demo-bucket',
  bucketAccountId: '000000000000',
  networkOrigin: 'Internet',
  vpcId: null,
  alias: 'demo-ap-abc-s3alias',
  arn: 'arn:aws:s3:us-east-1:000000000000:accesspoint/demo-ap',
  creationDate: '2026-12-01T10:00:00.000Z',
  publicAccessBlock: {
    blockPublicAcls: true,
    ignorePublicAcls: true,
    blockPublicPolicy: true,
    restrictPublicBuckets: true,
  },
  policy: null,
  isPolicyPublic: false,
  tags: { team: 'storage' },
  bucketType: 'general-purpose',
  scope: null,
};
const LIST_PATH = '/api/s3/access-points';
const DETAIL_PATH = `${LIST_PATH}/demo-ap`;
const BUCKETS_ROUTE = {
  body: { buckets: [{ name: 'demo-bucket', creationDate: null, region: 'us-east-1' }] },
};

describe('Access Points list', () => {
  it('should delete the selected access point and confirm it after the list refreshed', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [LIST_PATH]: () => ({ body: { accessPoints: isDeleted ? [] : [ACCESS_POINT] } }),
      [`DELETE ${DETAIL_PATH}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/s3/ap');

    await user.click(await screen.findByRole('radio', { name: 'Select demo-ap' }));
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'demo-ap');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText('Successfully deleted access point "demo-ap"'),
    ).toBeInTheDocument();
    expect(await screen.findByText('No access points')).toBeInTheDocument();
  });

  it('should show only the access points of the bucket on its Access Points tab', async () => {
    mockApi({
      '/api/s3/buckets/demo-bucket': {
        body: { bucket: { name: 'demo-bucket', creationDate: null, region: 'us-east-1' } },
      },
      [`${LIST_PATH}?bucket=demo-bucket`]: { body: { accessPoints: [ACCESS_POINT] } },
    });
    renderApp('/s3/buckets/demo-bucket?tab=access-points');

    expect(await screen.findByRole('link', { name: 'demo-ap' })).toHaveAttribute(
      'href',
      '/s3/ap/demo-ap',
    );
    expect(screen.queryByText('Data source name')).not.toBeInTheDocument();
  });
});

describe('Create access point', () => {
  it('should send the VPC, the chosen block settings, the policy and the bucket', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/s3/buckets': BUCKETS_ROUTE,
      [LIST_PATH]: { body: { accessPoints: [] } },
      [`POST ${LIST_PATH}`]: { status: 201, body: { accessPoint: ACCESS_POINT } },
    });
    renderApp('/s3/ap/create?bucket=demo-bucket');

    await user.type(await screen.findByRole('textbox', { name: 'Access Point name' }), 'demo-ap');
    await user.click(screen.getByRole('radio', { name: /Virtual private cloud/ }));
    await user.type(screen.getByRole('textbox', { name: 'VPC ID' }), 'vpc-0123456789abcdef0');
    await user.click(screen.getByRole('checkbox', { name: /Block all public access/ }));
    await user.click(screen.getByRole('checkbox', { name: /new access control lists/ }));
    fireEvent.change(screen.getByLabelText('Access point policy'), {
      target: { value: '{"Version":"2012-10-17"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Create access point' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([
        {
          name: 'demo-ap',
          bucket: 'demo-bucket',
          vpcId: 'vpc-0123456789abcdef0',
          publicAccessBlock: {
            blockPublicAcls: true,
            ignorePublicAcls: false,
            blockPublicPolicy: false,
            restrictPublicBuckets: false,
          },
          policy: '{"Version":"2012-10-17"}',
        },
      ]),
    );
    expect(
      await screen.findByText('Successfully created access point "demo-ap"'),
    ).toBeInTheDocument();
  });

  it("should go back to the bucket's Access Points tab when opened from it", async () => {
    const user = userEvent.setup();
    mockApi({
      '/api/s3/buckets': BUCKETS_ROUTE,
      '/api/s3/buckets/demo-bucket': {
        body: { bucket: { name: 'demo-bucket', creationDate: null, region: 'us-east-1' } },
      },
      [`${LIST_PATH}?bucket=demo-bucket`]: { body: { accessPoints: [ACCESS_POINT] } },
    });
    renderApp('/s3/ap/create?bucket=demo-bucket');

    await user.click(await screen.findByRole('button', { name: 'Cancel' }));

    expect(await screen.findByRole('link', { name: 'demo-ap' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /Access Points/, selected: true })).toBeInTheDocument();
  });

  it('should not send a form without a valid name and a bucket', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ '/api/s3/buckets': BUCKETS_ROUTE });
    renderApp('/s3/ap/create');

    await user.type(await screen.findByRole('textbox', { name: 'Access Point name' }), 'Bad_Name');
    await user.click(screen.getByRole('button', { name: 'Create access point' }));

    expect(await screen.findByText(/Use 3 to 50 lowercase letters/)).toBeInTheDocument();
    expect(screen.getByText('Choose a bucket.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIST_PATH)).toEqual([]);
  });
});

describe('Access point page', () => {
  it('should show the overview and save changed tags', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [DETAIL_PATH]: { body: { accessPoint: ACCESS_POINT } },
      [`PUT ${DETAIL_PATH}/tags`]: { status: 204 },
    });
    renderApp('/s3/ap/demo-ap');

    expect(await screen.findByText('demo-ap-abc-s3alias')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByDisplayValue('storage'), '-2');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', `${DETAIL_PATH}/tags`)).toEqual([
        { tags: { team: 'storage-2' }, loaded: { team: 'storage' } },
      ]),
    );
  });

  it('should delete the policy after the confirmation', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [DETAIL_PATH]: { body: { accessPoint: { ...ACCESS_POINT, policy: '{"Statement":[]}' } } },
      [`DELETE ${DETAIL_PATH}/policy`]: { status: 204 },
    });
    renderApp('/s3/ap/demo-ap?tab=permissions');

    expect(await screen.findByDisplayValue(/"Statement"/)).toBeInTheDocument();
    const deleteButtons = screen.getAllByRole('button', { name: 'Delete' });
    await user.click(deleteButtons[deleteButtons.length - 1] as HTMLElement);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText('Successfully deleted access point policy.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', `${DETAIL_PATH}/policy`)).toHaveLength(1);
  });

  it('should keep the form open when the emulator refuses a policy', async () => {
    const user = userEvent.setup();
    mockApi({
      [DETAIL_PATH]: { body: { accessPoint: ACCESS_POINT } },
      [`PUT ${DETAIL_PATH}/policy`]: {
        status: 400,
        body: errorBody('MalformedPolicy', 'Policy has invalid resource'),
      },
    });
    renderApp('/s3/ap/demo-ap/policy/edit');

    fireEvent.change(await screen.findByLabelText('Access point policy'), {
      target: { value: '{"Version":"2012-10-17"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Policy has invalid resource')).toBeInTheDocument();
  });

  it('should say when the access point does not exist', async () => {
    mockApi({
      [DETAIL_PATH]: { status: 404, body: errorBody('NoSuchAccessPoint', 'missing') },
    });
    renderApp('/s3/ap/demo-ap');

    expect(await screen.findByText('Access point not found')).toBeInTheDocument();
  });
});
