import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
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
const otherPolicy = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Sid: 'Theirs', Effect: 'Deny', Principal: '*', Action: 'ecr:*', Resource: '*' }],
});
const irelandRule: ReplicationRule = {
  destinations: [{ region: 'eu-west-1', registryId: REGISTRY_ID }],
  prefixFilters: ['prod'],
};
const oregonRule: ReplicationRule = {
  destinations: [{ region: 'us-west-2', registryId: REGISTRY_ID }],
  prefixFilters: [],
};

const NO_SCANNING_RULES: RegistryScanning = {
  scanType: 'BASIC',
  continuousScanFilters: [],
  scanOnPushFilters: [],
  manualScanFilters: [],
};

interface Settings {
  policy?: string | null;
  scanning?: Partial<RegistryScanning>;
  rules?: ReplicationRule[];
}

type Routes = Parameters<typeof mockApi>[0];

function mockSettings(settings: Settings = {}, extra: Routes = {}) {
  return mockApi({
    [POLICY_URL]: { body: { policy: settings.policy ?? null } },
    [`PUT ${POLICY_URL}`]: { status: 204 },
    [`DELETE ${POLICY_URL}`]: { status: 204 },
    [SCANNING_URL]: {
      body: {
        scanning: {
          ...NO_SCANNING_RULES,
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
    ...extra,
  });
}

/** A setting that is changed elsewhere after the page loaded it, so the first save or delete is refused. */
function changedElsewhere(url: string, before: object, after: object): Routes {
  let hasChanged = false;
  const answerChange = () => {
    if (hasChanged) return { status: 204 };
    hasChanged = true;
    return {
      status: 409,
      body: errorBody('ChangedSinceLoadedException', 'It changed since you opened this page.'),
    };
  };
  return {
    [url]: () => ({ body: hasChanged ? after : before }),
    [`PUT ${url}`]: answerChange,
    [`DELETE ${url}`]: answerChange,
  };
}

function replicationOf(rules: ReplicationRule[]) {
  return { replication: { registryId: REGISTRY_ID, rules } };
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
      expect(getRequestBodies(fetchMock, 'DELETE', POLICY_URL)).toEqual([{ loaded: policy }]);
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
      expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([{ policy, loaded: null }]);
    });

    it.each([
      ['edited', otherPolicy, /Saving again replaces the policy that is stored now/, 1],
      ['deleted', null, /The policy was deleted. Saving again stores yours/, 0],
    ])(
      'should keep the typed policy when it was %s elsewhere, and save it over the new state',
      async (_change, newPolicy, nextSave, shownPolicies) => {
        // Arrange
        const user = userEvent.setup();
        const fetchMock = mockSettings(
          {},
          changedElsewhere(POLICY_URL, { policy }, { policy: newPolicy }),
        );
        renderApp(`${FEATURES_PATH}/permissions`);
        await screen.findByRole('table', { name: 'Policy statements' });
        await user.click(screen.getByRole('button', { name: 'Edit policy JSON' }));
        const dialog = await screen.findByRole('dialog', { name: 'Edit policy JSON' });
        const typed = JSON.stringify({ Statement: [{ Sid: 'Typed' }] });
        fireEvent.change(within(dialog).getByLabelText('Registry policy'), {
          target: { value: typed },
        });

        // Act
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));

        // Assert
        await within(dialog).findByText('The registry policy changed since you opened this page');
        expect(within(dialog).getByText(nextSave)).toBeInTheDocument();
        expect(within(dialog).getByLabelText('Registry policy')).toHaveValue(typed);
        expect(within(dialog).queryAllByText(/Theirs/)).toHaveLength(shownPolicies);

        // Act
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));

        // Assert
        await screen.findByText('Successfully updated the registry policy.');
        expect(getRequestBodies(fetchMock, 'PUT', POLICY_URL)).toEqual([
          { policy: typed, loaded: policy },
          { policy: typed, loaded: newPolicy },
        ]);
      },
    );

    it('should delete nothing when the policy changed elsewhere, and show the new one', async () => {
      // Arrange
      const user = userEvent.setup();
      const fetchMock = mockSettings(
        {},
        changedElsewhere(POLICY_URL, { policy }, { policy: otherPolicy }),
      );
      renderApp(`${FEATURES_PATH}/permissions`);
      await screen.findByRole('table', { name: 'Policy statements' });

      // Act
      await user.click(screen.getByRole('button', { name: 'Delete policy' }));
      await user.type(screen.getByPlaceholderText('delete'), 'delete');
      await user.click(screen.getByRole('button', { name: 'Delete' }));

      // Assert
      expect(await screen.findByText('Failed to delete policy')).toBeInTheDocument();
      expect(await screen.findByText('Theirs')).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'DELETE', POLICY_URL)).toEqual([{ loaded: policy }]);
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
        {
          scanType: 'ENHANCED',
          continuousScanFilters: ['prod*'],
          scanOnPushFilters: ['*'],
          loaded: NO_SCANNING_RULES,
        },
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
        {
          scanType: 'BASIC',
          continuousScanFilters: [],
          scanOnPushFilters: [],
          loaded: {
            ...NO_SCANNING_RULES,
            scanType: 'ENHANCED',
            continuousScanFilters: ['*'],
            scanOnPushFilters: ['a'],
          },
        },
      ]);
    });

    it('should open with the filters of this moment, not with those of the page before', async () => {
      // Arrange
      const user = userEvent.setup();
      let filters = ['old'];
      mockSettings(
        {},
        {
          [SCANNING_URL]: () => ({
            body: { scanning: { ...NO_SCANNING_RULES, scanOnPushFilters: filters } },
          }),
        },
      );
      renderApp(FEATURES_PATH);
      expect(await screen.findByText('old')).toBeInTheDocument();
      filters = ['old', 'new'];

      // Act
      await user.click(screen.getByRole('link', { name: 'Edit scanning configuration' }));

      // Assert
      expect(await screen.findByRole('button', { name: 'Remove filter new' })).toBeInTheDocument();
    });

    it('should add the changes to the filters that were added elsewhere', async () => {
      // Arrange
      const user = userEvent.setup();
      const before = { ...NO_SCANNING_RULES, scanOnPushFilters: ['a', 'b'] };
      const after = { ...NO_SCANNING_RULES, scanOnPushFilters: ['a', 'b', 'elsewhere'] };
      const fetchMock = mockSettings(
        {},
        changedElsewhere(SCANNING_URL, { scanning: before }, { scanning: after }),
      );
      renderApp(`${FEATURES_PATH}/scanning/edit`);
      await user.click(await screen.findByRole('button', { name: 'Remove filter a' }));
      await user.type(screen.getByRole('textbox', { name: 'Scan on push filters' }), 'mine');

      // Act
      await user.click(screen.getByRole('button', { name: 'Save' }));
      expect(
        await screen.findByText('The scanning configuration changed since you opened this page'),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Remove filter elsewhere' })).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Save' }));

      // Assert
      await screen.findByText('Successfully updated the scanning configuration.');
      expect(getRequestBodies(fetchMock, 'PUT', SCANNING_URL)[1]).toMatchObject({
        scanOnPushFilters: ['b', 'elsewhere', 'mine'],
        loaded: after,
      });
    });

    it('should say what happens to filters for manual scans', async () => {
      // Arrange
      const user = userEvent.setup();
      mockSettings({ scanning: { manualScanFilters: ['legacy*'] } });
      renderApp(`${FEATURES_PATH}/scanning/edit`);

      // Act and Assert
      expect(await screen.findByText(/legacy\*.* saving keeps them\./)).toBeInTheDocument();
      await user.click(screen.getByRole('radio', { name: /^Enhanced scanning/ }));
      expect(screen.getByText(/legacy\*.* saving removes them\./)).toBeInTheDocument();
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
        { rules: [irelandRule, oregonRule], loaded: [irelandRule] },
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
        { rules: [oregonRule], loaded: [irelandRule, oregonRule] },
      ]);
    });

    describe('when the rules changed since the page loaded them', () => {
      const tokyoRule: ReplicationRule = {
        destinations: [{ region: 'ap-northeast-1', registryId: REGISTRY_ID }],
        prefixFilters: ['elsewhere'],
      };
      const changedTo = (before: ReplicationRule[], after: ReplicationRule[]) =>
        mockSettings(
          {},
          changedElsewhere(REPLICATION_URL, replicationOf(before), replicationOf(after)),
        );

      async function editFirstRule(user: ReturnType<typeof userEvent.setup>) {
        renderApp(`${FEATURES_PATH}/replication`);
        await user.click(await screen.findByRole('radio', { name: /rule 1/ }));
        await user.click(screen.getByRole('button', { name: 'Edit' }));
        const dialog = await screen.findByRole('dialog', { name: 'Edit replication rule 1' });
        await user.type(
          within(dialog).getByRole('textbox', { name: 'Repository filters - optional' }),
          'mine',
        );
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));
        await within(dialog).findByText('The replication rules changed since you opened this page');
        return dialog;
      }

      it('should change the same rule in the new list', async () => {
        // Arrange
        const user = userEvent.setup();
        const after = [tokyoRule, irelandRule];
        const fetchMock = changedTo([irelandRule], after);
        const dialog = await editFirstRule(user);

        // Act
        await user.click(within(dialog).getByRole('button', { name: 'Save' }));

        // Assert
        await screen.findByText('Successfully updated the replication rule.');
        expect(getRequestBodies(fetchMock, 'PUT', REPLICATION_URL)[1]).toEqual({
          rules: [tokyoRule, { ...irelandRule, prefixFilters: ['prod', 'mine'] }],
          loaded: after,
        });
      });

      it('should create the rule again when it is gone', async () => {
        // Arrange
        const user = userEvent.setup();
        const fetchMock = changedTo([irelandRule], [tokyoRule]);
        const dialog = await editFirstRule(user);
        expect(within(dialog).getByText(/The rule is no longer there/)).toBeInTheDocument();

        // Act
        await user.click(within(dialog).getByRole('button', { name: 'Create rule' }));

        // Assert
        await screen.findByText('Successfully created the replication rule.');
        expect(getRequestBodies(fetchMock, 'PUT', REPLICATION_URL)[1]).toMatchObject({
          rules: [tokyoRule, { ...irelandRule, prefixFilters: ['prod', 'mine'] }],
        });
      });

      it('should delete nothing and show the new list', async () => {
        // Arrange
        const user = userEvent.setup();
        const fetchMock = changedTo([irelandRule], [irelandRule, tokyoRule]);
        renderApp(`${FEATURES_PATH}/replication`);
        await user.click(await screen.findByRole('radio', { name: /rule 1/ }));

        // Act
        await user.click(screen.getByRole('button', { name: 'Delete' }));
        const dialog = await screen.findByRole('dialog', { name: 'Delete replication rule' });
        await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
        await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

        // Assert
        expect(await screen.findByText('Failed to delete replication rule')).toBeInTheDocument();
        expect(screen.getByText('It changed since you opened this page.')).toBeInTheDocument();
        expect(await screen.findByText('elsewhere')).toBeInTheDocument();
        expect(getRequestBodies(fetchMock, 'PUT', REPLICATION_URL)).toHaveLength(1);
      });
    });
  });
});
