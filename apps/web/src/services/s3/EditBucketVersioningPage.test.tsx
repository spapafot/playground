import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody } from '../../test/test-utils';
import { EditBucketVersioningPage } from './EditBucketVersioningPage';
import { createProperties, PROPERTIES_ROUTE } from './properties/properties-test-data';
import { LocationProbe, renderSettingsRoute } from './properties/render-settings-route';
import { s3Paths } from './s3-paths';
import { bucketRoute, mockS3Api, type MockRoute } from './s3-test-utils';
import type { BucketVersioning, Section } from './s3-types';

const EDIT_PATH = '/s3/buckets/demo/property/versioning/edit';
const VERSIONING_ROUTE = 'PUT /api/s3/buckets/demo/versioning';
const HTTP_NO_CONTENT = 204;

const disabledVersioning: Section<BucketVersioning> = {
  status: 'ok',
  value: { status: 'Disabled', mfaDelete: 'Disabled' },
};

function mockEditPage(versioning: Section<BucketVersioning>, versioningRoute?: MockRoute) {
  return mockS3Api({
    ...bucketRoute('demo'),
    [PROPERTIES_ROUTE]: { body: createProperties({ versioning }) },
    ...(versioningRoute ? { [VERSIONING_ROUTE]: versioningRoute } : {}),
  });
}

function renderEditPage() {
  return renderSettingsRoute(EDIT_PATH, [
    { path: s3Paths.editSettingPattern('versioning'), element: <EditBucketVersioningPage /> },
    { path: s3Paths.bucketPattern, element: <LocationProbe /> },
  ]);
}

describe('EditBucketVersioningPage', () => {
  describe('when versioning is supported', () => {
    it('should preselect Suspend for a bucket that is not versioned', async () => {
      // Arrange
      mockEditPage(disabledVersioning);

      // Act
      renderEditPage();

      // Assert
      expect(await screen.findByRole('radio', { name: /Suspend/ })).toBeChecked();
      expect(screen.getByRole('radio', { name: 'Enable' })).not.toBeChecked();
    });

    it('should not offer Suspend on a bucket with Object Lock', async () => {
      // Arrange
      mockS3Api({
        ...bucketRoute('demo'),
        [PROPERTIES_ROUTE]: {
          body: createProperties({
            versioning: { status: 'ok', value: { status: 'Enabled', mfaDelete: 'Disabled' } },
            objectLock: { status: 'ok', value: { enabled: true, defaultRetention: null } },
          }),
        },
      });

      // Act
      renderEditPage();

      // Assert
      expect(await screen.findByRole('radio', { name: /Suspend/ })).toBeDisabled();
      expect(screen.getByRole('radio', { name: 'Enable' })).toBeChecked();
      expect(
        screen.getByText("Bucket Versioning can't be suspended while Object Lock is enabled."),
      ).toBeInTheDocument();
    });

    it('should send enabled true and return to the Properties tab after saving', async () => {
      // Arrange
      const user = userEvent.setup();
      const api = mockEditPage(disabledVersioning, { status: HTTP_NO_CONTENT });
      renderEditPage();
      await user.click(await screen.findByRole('radio', { name: 'Enable' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Successfully edited Bucket Versioning.')).toBeInTheDocument();
      expect(api.requestsTo(VERSIONING_ROUTE)[0]?.body).toEqual({ enabled: true });
      await waitFor(() =>
        expect(screen.getByTestId('location')).toHaveTextContent('/s3/buckets/demo?tab=properties'),
      );
    });

    it('should send nothing when nothing was changed', async () => {
      const user = userEvent.setup();
      const api = mockEditPage(disabledVersioning, { status: HTTP_NO_CONTENT });
      renderEditPage();

      await user.click(await screen.findByRole('button', { name: 'Save changes' }));

      expect(await screen.findByTestId('location')).toBeInTheDocument();
      expect(api.requestsTo(VERSIONING_ROUTE)).toHaveLength(0);
    });

    it('should show the API error and stay on the page when saving fails', async () => {
      // Arrange
      const user = userEvent.setup();
      mockEditPage(disabledVersioning, {
        status: 500,
        body: errorBody('InternalError', 'Versioning exploded'),
      });
      renderEditPage();
      await user.click(await screen.findByRole('radio', { name: 'Enable' }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Save changes' }));

      // Assert
      expect(await screen.findByText('Versioning exploded')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Edit Bucket Versioning');
    });
  });

  describe('when the emulator does not support versioning', () => {
    it('should show the unsupported alert and disable Save changes', async () => {
      // Arrange
      mockEditPage({ status: 'unsupported' });

      // Act
      renderEditPage();

      // Assert
      expect(await screen.findByText('Not supported by the emulator')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Save changes' })).toBeDisabled();
    });
  });
});
