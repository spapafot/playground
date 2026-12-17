import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { Analyzer, BucketFinding } from './access-analyzer-types';

const API = '/api/s3/access-analyzer';
const PAGE = '/s3/access-analyzer';
const ANALYZER: Analyzer = {
  name: 'account',
  arn: 'arn:aws:access-analyzer:us-east-1:000000000000:analyzer/account',
  status: 'ACTIVE',
  createdAt: '2026-12-01T10:00:00.000Z',
};
const PUBLIC_FINDING: BucketFinding = {
  id: 'f1',
  bucketName: 'open-data',
  isPublic: true,
  status: 'ACTIVE',
  accessLevels: ['List', 'Read'],
  actions: ['s3:GetObject', 's3:ListBucket'],
  principals: ['*'],
  condition: {},
  sources: ['POLICY'],
  updatedAt: '2026-12-01T10:00:00.000Z',
  isPublicAccessBlocked: false,
};
const SHARED_FINDING: BucketFinding = {
  ...PUBLIC_FINDING,
  id: 'f2',
  bucketName: 'partner-data',
  isPublic: false,
  principals: ['111122223333'],
  isPublicAccessBlocked: null,
};

describe('IAM Access Analyzer for S3 page', () => {
  it('should create the analyzer when the account has none', async () => {
    const user = userEvent.setup();
    let isCreated = false;
    const fetchMock = mockApi({
      [API]: () => ({ body: { analyzer: isCreated ? ANALYZER : null } }),
      [`POST ${API}`]: () => {
        isCreated = true;
        return { status: 201, body: { analyzer: { name: 'account' } } };
      },
      [`${API}/findings`]: { body: { findings: [] } },
    });
    renderApp(PAGE);

    await user.click(await screen.findByRole('button', { name: 'Create analyzer' }));
    const dialog = await screen.findByRole('dialog');
    const name = within(dialog).getByRole('textbox', { name: 'Name' });
    await user.clear(name);
    await user.type(name, '1st');
    await user.click(within(dialog).getByRole('button', { name: 'Create analyzer' }));
    expect(await within(dialog).findByText(/Start with a letter/)).toBeInTheDocument();
    await user.clear(name);
    await user.type(name, 'account');
    await user.click(within(dialog).getByRole('button', { name: 'Create analyzer' }));

    expect(await screen.findByText('Successfully created analyzer "account"')).toBeInTheDocument();
    expect(await screen.findByText('No bucket policy allows public access.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API)).toEqual([{ name: 'account' }]);
  });

  it('should separate public buckets from shared ones', async () => {
    mockApi({
      [API]: { body: { analyzer: ANALYZER } },
      [`${API}/findings`]: { body: { findings: [PUBLIC_FINDING, SHARED_FINDING] } },
    });
    renderApp(PAGE);

    const publicTable = await screen.findByRole('grid', { name: 'Public access findings' });
    const sharedTable = screen.getByRole('grid', { name: 'Cross-account access findings' });

    expect(await within(publicTable).findByRole('link', { name: 'open-data' })).toHaveAttribute(
      'href',
      '/s3/buckets/open-data?tab=permissions',
    );
    expect(within(publicTable).getByText('Everyone (*)')).toBeInTheDocument();
    expect(within(publicTable).getByText('List, Read')).toBeInTheDocument();
    expect(within(sharedTable).getByText('111122223333')).toBeInTheDocument();
    expect(within(sharedTable).queryByText('open-data')).not.toBeInTheDocument();
    expect(screen.getByText('1 bucket has public access')).toBeInTheDocument();
  });

  it('should block public access after a confirmation', async () => {
    const user = userEvent.setup();
    let isBlocked = false;
    mockApi({
      [API]: { body: { analyzer: ANALYZER } },
      [`${API}/findings`]: () => ({
        body: { findings: [{ ...PUBLIC_FINDING, isPublicAccessBlocked: isBlocked }] },
      }),
      [`POST ${API}/buckets/open-data/block-public-access`]: () => {
        isBlocked = true;
        return { status: 204 };
      },
    });
    renderApp(PAGE);

    await user.click(await screen.findByRole('radio', { name: 'Select open-data f1' }));
    await user.click(screen.getByRole('button', { name: 'Block all public access' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Block' }));

    expect(
      await screen.findByText('Successfully blocked all public access to bucket "open-data"'),
    ).toBeInTheDocument();
    expect(await screen.findByText('On')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Block all public access' })).toBeDisabled();
    expect(screen.queryByText('1 bucket has public access')).not.toBeInTheDocument();
  });

  it('should show why the analyzer could not be loaded', async () => {
    mockApi({ [API]: { status: 500, body: errorBody('InternalError', 'Analyzer failed') } });
    renderApp(PAGE);

    expect(await screen.findByText(/Analyzer failed/)).toBeInTheDocument();
  });
});
