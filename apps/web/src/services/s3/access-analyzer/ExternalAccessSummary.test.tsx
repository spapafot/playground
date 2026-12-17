import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import type { Analyzer, BucketFinding } from './access-analyzer-types';

const API = '/api/s3/access-analyzer';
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

describe('External access summary of the bucket list', () => {
  it('should count the buckets with active findings', async () => {
    mockApi({
      '/api/s3/buckets': { body: { buckets: [] } },
      [API]: { body: { analyzer: ANALYZER } },
      [`${API}/findings`]: {
        body: {
          findings: [
            PUBLIC_FINDING,
            { ...PUBLIC_FINDING, id: 'f3' },
            { ...SHARED_FINDING, status: 'ARCHIVED' },
          ],
        },
      },
    });
    renderApp('/s3/buckets');

    expect(await screen.findByText('External access summary')).toBeInTheDocument();
    expect(screen.getByText('Buckets with public access').closest('dt')).toBeInTheDocument();
    const counts = screen
      .getAllByRole('definition', { hidden: true })
      .map(({ textContent }) => textContent);
    expect(counts).toEqual(['US East (N. Virginia) us-east-1', '1', '0']);
  });

  it('should stay away without an analyzer', async () => {
    mockApi({
      '/api/s3/buckets': { body: { buckets: [] } },
      [API]: { body: { analyzer: null } },
    });
    renderApp('/s3/buckets');

    expect(await screen.findByText('No buckets')).toBeInTheDocument();
    expect(screen.queryByText('External access summary')).not.toBeInTheDocument();
  });
});
