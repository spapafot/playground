import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { cloudwatchApiUrls } from '../cloudwatch-test-data';
import {
  createS3TableIntegration,
  S3_TABLE_INTEGRATION_ARN,
  telemetryApiUrls,
} from './telemetry-test-data';

const TAB_PATH = '/cloudwatch/ingestion?tab=s3-table-integrations';
const CREATE_PATH = '/cloudwatch/ingestion/s3-table-integrations/create';
const KMS_KEY_ARN = 'arn:aws:kms:us-east-1:000000000000:key/1234abcd-12ab-34cd-56ef-1234567890ab';
const EXISTING_ROLE_ARN = 'arn:aws:iam::000000000000:role/logs-to-tables';

function baseRoutes() {
  return {
    [cloudwatchApiUrls.alarms]: { body: { alarms: [] } },
    [telemetryApiUrls.s3TableIntegrationSources(S3_TABLE_INTEGRATION_ARN)]: {
      body: { sources: [] },
    },
    '/api/kms/keys?manager=customer': { body: { keys: [] } },
    '/api/cloudwatch/service-roles': {
      body: {
        roles: [
          {
            name: 'logs-to-tables',
            arn: EXISTING_ROLE_ARN,
            servicePrincipals: ['logs.amazonaws.com'],
            createdAt: null,
          },
        ],
      },
    },
  };
}

describe('S3 table integrations', () => {
  describe('on the Ingestion page', () => {
    it('should list the integration and refuse a second one', async () => {
      // Arrange
      mockApi({
        ...baseRoutes(),
        [telemetryApiUrls.s3TableIntegrations]: {
          body: {
            integrations: [
              createS3TableIntegration({
                encryption: { algorithm: 'aws:kms', kmsKeyArn: KMS_KEY_ARN },
              }),
            ],
          },
        },
      });

      // Act
      renderApp(TAB_PATH);

      // Assert
      const row = (await screen.findByText(S3_TABLE_INTEGRATION_ARN)).closest('tr');
      expect(row).not.toBeNull();
      const cells = within(row as HTMLElement);
      expect(cells.getByText('Active')).toBeVisible();
      expect(cells.getByText('SSE-KMS')).toBeVisible();
      expect(
        cells.getByText(
          'arn:aws:s3tables:us-east-1:000000000000:bucket/aws-cloudwatch-telemetry-0123456789abcdef',
        ),
      ).toBeVisible();
      expect(cells.getByRole('link', { name: 'logs-to-tables' })).toHaveAttribute(
        'href',
        '/iam/roles/logs-to-tables',
      );
      expect(screen.getByRole('tab', { name: 'S3 table integrations' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
      // A disabled button with a reason stays focusable, so it is aria-disabled
      expect(screen.getByRole('button', { name: 'Create S3 table integration' })).toHaveAttribute(
        'aria-disabled',
        'true',
      );
    });

    it('should delete the integration after the typed confirmation', async () => {
      // Arrange
      const user = userEvent.setup();
      let integrations = [createS3TableIntegration()];
      const fetchMock = mockApi({
        ...baseRoutes(),
        [telemetryApiUrls.s3TableIntegrations]: () => ({ body: { integrations } }),
        [`DELETE ${telemetryApiUrls.s3TableIntegration(S3_TABLE_INTEGRATION_ARN)}`]: () => {
          integrations = [];
          return { status: 204 };
        },
      });
      renderApp(TAB_PATH);
      await user.click(
        await screen.findByRole('radio', { name: `Select ${S3_TABLE_INTEGRATION_ARN}` }),
      );

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = within(await screen.findByRole('dialog'));
      await user.type(dialog.getByRole('textbox'), 'delete');
      await user.click(dialog.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(
        await screen.findByText(`S3 table integration ${S3_TABLE_INTEGRATION_ARN} was deleted.`),
      ).toBeVisible();
      expect(await screen.findByText('No S3 table integrations')).toBeVisible();
      expect(
        fetchMock.mock.calls.filter(
          ([, init]) => (init as RequestInit | undefined)?.method === 'DELETE',
        ),
      ).toHaveLength(1);
    });

    it('should open the create page from the empty list', async () => {
      // Arrange
      const user = userEvent.setup();
      mockApi({
        ...baseRoutes(),
        [telemetryApiUrls.s3TableIntegrations]: { body: { integrations: [] } },
      });
      renderApp(TAB_PATH);
      await screen.findByText('No S3 table integrations');

      // Act: the empty list has its own button after the header's
      const emptyAction = screen
        .getAllByRole('button', { name: 'Create S3 table integration' })
        .at(-1);
      expect(emptyAction).toBeDefined();
      await user.click(emptyAction as HTMLElement);

      // Assert
      expect(
        await screen.findByRole('heading', { level: 1, name: 'Create S3 table integration' }),
      ).toBeVisible();
      expect(document.title).toBe(
        'Create S3 table integration | Ingestion | CloudWatch | us-east-1',
      );
    });
  });

  describe('on the create page', () => {
    it('should create an integration with a new role and Amazon S3 managed keys', async () => {
      // Arrange
      const user = userEvent.setup();
      let integrations: ReturnType<typeof createS3TableIntegration>[] = [];
      const fetchMock = mockApi({
        ...baseRoutes(),
        [telemetryApiUrls.s3TableIntegrations]: () => ({ body: { integrations } }),
        [`POST ${telemetryApiUrls.s3TableIntegrations}`]: () => {
          integrations = [createS3TableIntegration()];
          return { status: 201, body: { integration: integrations[0] } };
        },
      });
      renderApp(CREATE_PATH);
      const roleName = await screen.findByRole('textbox', { name: 'Service role name' });
      await user.clear(roleName);
      await user.type(roleName, 'logs-to-tables');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create S3 table integration' }));

      // Assert
      expect(await screen.findByText('The S3 table integration was created.')).toBeVisible();
      expect(await screen.findByText(S3_TABLE_INTEGRATION_ARN)).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.s3TableIntegrations)).toEqual([
        {
          role: { newRoleName: 'logs-to-tables' },
          encryption: { algorithm: 'AES256', kmsKeyArn: null },
        },
      ]);
    });

    it('should need the ARN of a KMS key for SSE-KMS and send it with an existing role', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockApi({
        ...baseRoutes(),
        [telemetryApiUrls.s3TableIntegrations]: { body: { integrations: [] } },
        [`POST ${telemetryApiUrls.s3TableIntegrations}`]: {
          status: 201,
          body: { integration: createS3TableIntegration() },
        },
      });
      renderApp(CREATE_PATH);
      await user.click(
        await screen.findByRole('radio', {
          name: 'Server-side encryption with AWS Key Management Service keys (SSE-KMS)',
        }),
      );
      await user.click(screen.getByRole('radio', { name: 'Use an existing service role' }));
      await user.click(screen.getByRole('button', { name: 'Create S3 table integration' }));
      expect(await screen.findByText('Choose a KMS key.')).toBeVisible();
      expect(screen.getByText('Choose a service role.')).toBeVisible();
      const keyField = screen.getByRole('combobox', { name: 'AWS KMS key' });
      await user.type(keyField, 'alias/logs');
      expect(
        await screen.findByText(
          'Enter the ARN of a KMS key, such as arn:aws:kms:us-east-1:111122223333:key/<key id>.',
        ),
      ).toBeVisible();

      // Act
      await user.clear(keyField);
      await user.type(keyField, KMS_KEY_ARN);
      await user.click(screen.getByRole('button', { name: /Service role/ }));
      await user.click(await screen.findByRole('option', { name: /logs-to-tables/ }));
      await user.click(screen.getByRole('button', { name: 'Create S3 table integration' }));

      // Assert
      expect(await screen.findByText('The S3 table integration was created.')).toBeVisible();
      expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.s3TableIntegrations)).toEqual([
        {
          role: { roleArn: EXISTING_ROLE_ARN },
          encryption: { algorithm: 'aws:kms', kmsKeyArn: KMS_KEY_ARN },
        },
      ]);
    });

    it('should show a taken role name on the role field', async () => {
      // Arrange
      const user = userEvent.setup();
      const message =
        'A role named taken-role already exists. Choose it as an existing role or enter another name.';
      mockApi({
        ...baseRoutes(),
        [telemetryApiUrls.s3TableIntegrations]: { body: { integrations: [] } },
        [`POST ${telemetryApiUrls.s3TableIntegrations}`]: {
          status: 400,
          body: errorBody('RoleNameTakenException', message),
        },
      });
      renderApp(CREATE_PATH);
      const roleName = await screen.findByRole('textbox', { name: 'Service role name' });
      await user.clear(roleName);
      await user.type(roleName, 'taken-role');

      // Act
      await user.click(screen.getByRole('button', { name: 'Create S3 table integration' }));

      // Assert
      expect(await screen.findByText(message)).toBeVisible();
      expect(
        screen.queryByText(/already has an S3 table integration in this Region/),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('heading', { level: 1, name: 'Create S3 table integration' }),
      ).toBeVisible();
    });

    it('should not create a second integration', async () => {
      // Arrange
      const fetchMock = mockApi({
        ...baseRoutes(),
        [telemetryApiUrls.s3TableIntegrations]: {
          body: { integrations: [createS3TableIntegration()] },
        },
      });

      // Act
      renderApp(CREATE_PATH);

      // Assert
      expect(
        await screen.findByText(
          'This account already has an S3 table integration in this Region. Delete it to create another.',
        ),
      ).toBeVisible();
      expect(screen.getByRole('button', { name: 'Create S3 table integration' })).toBeDisabled();
      expect(getRequestBodies(fetchMock, 'POST', telemetryApiUrls.s3TableIntegrations)).toEqual([]);
    });
  });
});
