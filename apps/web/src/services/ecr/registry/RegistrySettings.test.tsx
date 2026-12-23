import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { RegistryScanning, ReplicationRule } from './registry-queries';

const FEATURES_PATH = '/ecr/private-registry/features-settings';
const POLICY_URL = '/api/ecr/registry/policy';
const SCANNING_URL = '/api/ecr/registry/scanning';
const REPLICATION_URL = '/api/ecr/registry/replication';
const REGISTRY_ID = '000000000000';

const policy = JSON.stringify({
  Version: '2012-10-17',
  Statement: [
    {
      Sid: 'AllowReplication',
      Effect: 'Allow',
      Principal: { AWS: 'arn:aws:iam::111122223333:root' },
      Action: ['ecr:ReplicateImage'],
      Resource: '*',
    },
  ],
});
const irelandRule: ReplicationRule = {
  destinations: [{ region: 'eu-west-1', registryId: REGISTRY_ID }],
  prefixFilters: ['prod'],
};
const oregonRule: ReplicationRule = {
  destinations: [{ region: 'us-west-2', registryId: REGISTRY_ID }],
  prefixFilters: [],
};

interface Settings {
  policy?: string | null;
  scanning?: Partial<RegistryScanning>;
  rules?: ReplicationRule[];
}

function mockSettings(settings: Settings = {}) {
  return mockApi({
    [POLICY_URL]: { body: { policy: settings.policy ?? null } },
    [`PUT ${POLICY_URL}`]: { status: 204 },
    [`DELETE ${POLICY_URL}`]: { status: 204 },
    [SCANNING_URL]: {
      body: {
        scanning: {
          scanType: 'BASIC',
          continuousScanFilters: [],
          scanOnPushFilters: [],
          ...settings.scanning,
        },
      },
    },
    [`PUT ${SCANNING_URL}`]: { status: 204 },
    [REPLICATION_URL]: {
      body: { replication: { registryId: REGISTRY_ID, rules: settings.rules ?? [] } },
    },
    [`PUT ${REPLICATION_URL}`]: { status: 204 },
    '/api/ecr/registry/cache-rules': { body: { cacheRules: [] } },
    '/api/ecr/registry/creation-templates': { body: { creationTemplates: [] } },
  });
}

describe('Features & Settings', () => {
  it('should show the state of each feature and link to its page', async () => {
    // Arrange
    mockSettings({
      policy,
      scanning: { scanOnPushFilters: ['prod/*', 'web'] },
      rules: [irelandRule],
    });

    // Act
    renderApp(FEATURES_PATH);

    // Assert
    expect(await screen.findByText('prod/*, web')).toBeInTheDocument();
    expect(screen.getByText('Basic scanning')).toBeInTheDocument();
    expect(screen.queryByText('Continuous scan')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View permissions' })).toHaveAttribute(
      'href',
      `${FEATURES_PATH}/permissions`,
    );
    expect(
      screen.getByText('Replication rules').closest('dt')?.nextElementSibling,
    ).toHaveTextContent('1');
  });

  describe('permissions', () => {
    it('should list the statements and delete the policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSettings({ policy });
      renderApp(`${FEATURES_PATH}/permissions`);
      const table = await screen.findByRole('table', { name: 'Policy statements' });
      expect(within(table).getByText('AWS: arn:aws:iam::111122223333:root')).toBeInTheDocument();

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete policy' }));
      await user.type(screen.getByPlaceholderText('delete'), 'delete');
      await user.click(screen.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Policy of this registry was deleted.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', POLICY_URL)).toHaveLength(1);
    });

    it('should refuse text that is no JSON and save a policy', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSettings();
      renderApp(`${FEATURES_PATH}/permissions`);
      await screen.findByText('No registry policy');
      const [editButton] = screen.getAllByRole('button', { name: 'Edit policy JSON' });
      await user.click(editButton!);
      const editor = await screen.findByLabelText('Registry policy');

      // Act
      fireEvent.change(editor, { target: { value: '{' } });
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(await screen.findByText('The policy is not valid JSON.')).toBeInTheDocument();
      fireEvent.change(editor, { target: { value: policy } });
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText('Successfully updated the registry policy.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([{ policy }]);
    });
  });

  describe('scanning configuration', () => {
    it('should save enhanced scanning with a filter that was only typed', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSettings();
      renderApp(`${FEATURES_PATH}/scanning/edit`);

      // Act
      await user.click(await screen.findByRole('radio', { name: /^Enhanced scanning/ }));
      await user.type(screen.getByRole('textbox', { name: 'Continuous scan filters' }), 'prod*');
      await user.click(screen.getByRole('checkbox', { name: 'Scan on push all repositories' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(
        await screen.findByText('Successfully updated the scanning configuration.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', SCANNING_URL)).toEqual([
        { scanType: 'ENHANCED', continuousScanFilters: ['prod*'], scanOnPushFilters: ['*'] },
      ]);
    });

    it('should drop the continuous filters when it returns to basic scanning', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSettings({
        scanning: { scanType: 'ENHANCED', continuousScanFilters: ['*'], scanOnPushFilters: ['a'] },
      });
      renderApp(`${FEATURES_PATH}/scanning/edit`);

      // Act
      await user.click(await screen.findByRole('radio', { name: /^Basic scanning/ }));
      await user.click(screen.getByRole('button', { name: 'Remove filter a' }));
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText('Successfully updated the scanning configuration.');
      expect(getRequestBodies(fetchMock, 'PUT', SCANNING_URL)).toEqual([
        { scanType: 'BASIC', continuousScanFilters: [], scanOnPushFilters: [] },
      ]);
    });

    it('should not save a filter with upper case letters', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSettings();
      renderApp(`${FEATURES_PATH}/scanning/edit`);

      // Act
      await user.type(await screen.findByRole('textbox', { name: 'Scan on push filters' }), 'Prod');
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      expect(await screen.findByText(/^Use lowercase letters/)).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', SCANNING_URL)).toHaveLength(0);
    });
  });

  describe('replication', () => {
    it('should add a rule after the ones that exist', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSettings({ rules: [irelandRule] });
      renderApp(`${FEATURES_PATH}/replication`);
      await screen.findByText('Europe (Ireland) eu-west-1');
      await user.click(screen.getByRole('button', { name: 'Create rule' }));
      const dialog = await screen.findByRole('dialog', { name: 'Create replication rule' });

      // Act
      await user.click(within(dialog).getByRole('button', { name: 'Create rule' }));
      expect(await within(dialog).findByText('Choose a Region.')).toBeInTheDocument();
      await user.click(within(dialog).getByRole('button', { name: /Destination Region 1/ }));
      await user.click(await screen.findByRole('option', { name: /us-west-2/ }));
      await user.click(within(dialog).getByRole('button', { name: 'Create rule' }));

      // Assert
      expect(
        await screen.findByText('Successfully created the replication rule.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', REPLICATION_URL)).toEqual([
        { rules: [irelandRule, oregonRule] },
      ]);
    });

    it('should delete only the selected rule', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSettings({ rules: [irelandRule, oregonRule] });
      renderApp(`${FEATURES_PATH}/replication`);
      await user.click(await screen.findByRole('radio', { name: /rule 1/ }));

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete' }));
      const dialog = await screen.findByRole('dialog', { name: 'Delete replication rule' });
      await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
      await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Replication rule 1 was deleted.')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'PUT', REPLICATION_URL)).toEqual([
        { rules: [oregonRule] },
      ]);
    });
  });
});
