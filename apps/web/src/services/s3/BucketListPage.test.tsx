import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import type { Bucket } from '../../api/types';
import { errorBody, mockApi, renderApp } from '../../test/test-utils';

const BUCKETS_PATH = '/s3/buckets';
const BUCKETS_API_PATH = '/api/s3/buckets';

function createBucket(name: string): Bucket {
  return {
    name,
    region: 'us-east-1',
    creationDate: '2026-11-14T08:41:22.000Z',
    arn: `arn:aws:s3:::${name}`,
  };
}

const buckets = [createBucket('alpha-assets'), createBucket('beta-logs')];

describe('BucketListPage', () => {
  describe('when the emulator has buckets', () => {
    it('should render a row for each bucket with its region', async () => {
      // Arrange
      mockApi({ [BUCKETS_API_PATH]: { body: { buckets } } });

      // Act
      renderApp(BUCKETS_PATH);

      // Assert
      expect(await screen.findByRole('link', { name: 'alpha-assets' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'beta-logs' })).toBeInTheDocument();
      expect(screen.getAllByText('US East (N. Virginia) us-east-1')).toHaveLength(2);
      expect(screen.getByText('(2)')).toBeInTheDocument();
    });

    it('should show the console tab label, badge and table description', async () => {
      // Arrange
      mockApi({ [BUCKETS_API_PATH]: { body: { buckets } } });

      // Act
      renderApp(BUCKETS_PATH);

      // Assert
      const tab = await screen.findByRole('tab', { name: /General purpose buckets/ });
      expect(within(tab).getByText('All AWS Regions')).toBeInTheDocument();
      expect(screen.getByText('Buckets are containers for data stored in S3.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Refresh Buckets' })).toBeInTheDocument();
    });

    it('should show only the Amazon S3 root crumb, as the console does', async () => {
      // Arrange
      mockApi({ [BUCKETS_API_PATH]: { body: { buckets } } });

      // Act
      renderApp(BUCKETS_PATH);

      // Assert
      const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
      expect(breadcrumbs.getAllByText('Amazon S3').length).toBeGreaterThan(0);
      expect(breadcrumbs.queryByText('Buckets')).not.toBeInTheDocument();
    });

    it('should drop the selection when a refresh no longer lists the bucket', async () => {
      // Arrange
      const user = userEvent.setup();
      let listed = buckets;
      mockApi({ [BUCKETS_API_PATH]: () => ({ body: { buckets: listed } }) });
      renderApp(BUCKETS_PATH);
      await user.click(await screen.findByRole('radio', { name: /beta-logs/ }));
      expect(screen.getByRole('button', { name: 'Copy ARN' })).toBeEnabled();

      // Act
      listed = [createBucket('alpha-assets')];
      await user.click(screen.getByRole('button', { name: 'Refresh Buckets' }));

      // Assert
      await waitFor(() =>
        expect(screen.queryByRole('link', { name: 'beta-logs' })).not.toBeInTheDocument(),
      );
      expect(screen.getByRole('button', { name: 'Copy ARN' })).toBeDisabled();
    });

    it('should list 100 buckets per page with wrapped lines by default', async () => {
      // Arrange
      const user = userEvent.setup();
      const manyBuckets = Array.from({ length: 30 }, (_, index) =>
        createBucket(`bucket-${String(index).padStart(2, '0')}`),
      );
      mockApi({ [BUCKETS_API_PATH]: { body: { buckets: manyBuckets } } });
      renderApp(BUCKETS_PATH);
      expect(await screen.findByRole('link', { name: 'bucket-29' })).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Preferences' }));

      // Assert
      const dialog = screen.getByRole('dialog', { name: 'Preferences' });
      expect(within(dialog).getByRole('radio', { name: '100 buckets' })).toBeChecked();
      expect(within(dialog).getByRole('checkbox', { name: /Wrap lines/ })).toBeChecked();
    });

    it('should link each bucket name to its bucket page', async () => {
      // Arrange
      mockApi({ [BUCKETS_API_PATH]: { body: { buckets } } });

      // Act
      renderApp(BUCKETS_PATH);

      // Assert
      const bucketLink = await screen.findByRole('link', { name: 'alpha-assets' });
      expect(bucketLink).toHaveAttribute('href', '/s3/buckets/alpha-assets');
    });

    it('should narrow the rows when a filter text is entered', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [BUCKETS_API_PATH]: { body: { buckets } } });
      renderApp(BUCKETS_PATH);
      await screen.findByRole('link', { name: 'alpha-assets' });

      // Act
      await user.type(screen.getByPlaceholderText('Find buckets by name'), 'logs');

      // Assert
      await waitFor(() => {
        expect(screen.queryByRole('link', { name: 'alpha-assets' })).not.toBeInTheDocument();
      });
      expect(screen.getByRole('link', { name: 'beta-logs' })).toBeInTheDocument();
    });

    it('should copy the ARN of the selected bucket and confirm it', async () => {
      // Arrange
      const user = userEvent.setup();
      const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
      mockApi({ [BUCKETS_API_PATH]: { body: { buckets } } });
      renderApp(BUCKETS_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select beta-logs' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Copy ARN' }));

      // Assert
      expect(writeText).toHaveBeenCalledWith('arn:aws:s3:::beta-logs');
      expect(await screen.findByText('ARN copied: arn:aws:s3:::beta-logs')).toBeInTheDocument();
    });

    it('should open the Create bucket page when Create bucket is clicked', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [BUCKETS_API_PATH]: { body: { buckets } } });
      renderApp(BUCKETS_PATH);
      await screen.findByRole('link', { name: 'alpha-assets' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Create bucket' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: /Create bucket/ }),
      ).toBeInTheDocument();
    });

    it('should open the Delete bucket page for the selected bucket', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({ [BUCKETS_API_PATH]: { body: { buckets } } });
      renderApp(BUCKETS_PATH);
      await user.click(await screen.findByRole('radio', { name: 'Select beta-logs' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: /Delete bucket/ }),
      ).toBeInTheDocument();
    });
  });

  describe('when the emulator has no buckets', () => {
    it('should show the empty state', async () => {
      // Arrange
      mockApi({ [BUCKETS_API_PATH]: { body: { buckets: [] } } });

      // Act
      renderApp(BUCKETS_PATH);

      // Assert
      expect(await screen.findByText('No buckets')).toBeInTheDocument();
      expect(screen.getByText("You don't have any buckets in the emulator.")).toBeInTheDocument();
    });
  });

  describe('when loading the buckets fails', () => {
    it('should show the error and load the buckets after Retry is clicked', async () => {
      // Arrange
      const user = userEvent.setup();
      let requestCount = 0;
      mockApi({
        [BUCKETS_API_PATH]: () => {
          requestCount += 1;
          return requestCount === 1
            ? { status: 500, body: errorBody('InternalError', 'The emulator exploded') }
            : { body: { buckets } };
        },
      });
      renderApp(BUCKETS_PATH);
      expect(await screen.findByText('The emulator exploded')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Retry' }));

      // Assert
      expect(await screen.findByRole('link', { name: 'alpha-assets' })).toBeInTheDocument();
      expect(screen.queryByText('The emulator exploded')).not.toBeInTheDocument();
    });

    it('should explain that the operation is unsupported when the emulator lacks it', async () => {
      // Arrange
      mockApi({
        [BUCKETS_API_PATH]: {
          status: 501,
          body: errorBody('UNSUPPORTED', 'ListBuckets is not implemented'),
        },
      });

      // Act
      renderApp(BUCKETS_PATH);

      // Assert
      expect(await screen.findByText('Not supported by the emulator')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Retry' })).not.toBeInTheDocument();
    });
  });
});
