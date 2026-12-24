import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { ec2Paths } from '../ec2-paths';
import { dataProtection } from '../volumes/ebs-test-data';
import { settingsPath } from './settings-paths';

function mockSettingsApi(overrides: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    '/api/ec2/settings/data-protection': {
      body: {
        dataProtection: dataProtection({
          imageBlockPublicAccessState: 'block-new-sharing',
          instanceMetadataDefaults: {
            httpEndpoint: 'enabled',
            httpTokens: 'required',
            httpTokensEnforced: null,
            httpPutResponseHopLimit: 2,
            instanceMetadataTags: null,
          },
        }),
      },
    },
    'PUT /api/ec2/settings/ebs-encryption': { status: 204 },
    'PUT /api/ec2/settings/snapshot-block-public-access': { status: 204 },
    'PUT /api/ec2/settings/instance-metadata-defaults': { status: 204 },
    '/api/ec2/settings/serial-console': { body: { serialConsoleAccess: { enabled: false } } },
    'PUT /api/ec2/settings/serial-console': { status: 204 },
    '/api/ec2/settings/credit-specifications': {
      body: {
        creditSpecifications: [
          { instanceFamily: 't2', cpuCredits: 'standard' },
          { instanceFamily: 't3', cpuCredits: 'unlimited' },
        ],
      },
    },
    'PUT /api/ec2/settings/credit-specifications/t3': { status: 204 },
    '/api/ec2/settings/allowed-images': {
      body: {
        allowedImages: { state: 'audit-mode', imageCriteria: [{ ImageProviders: ['amazon'] }] },
      },
    },
    'PUT /api/ec2/settings/allowed-images': { status: 204 },
    '/api/ec2/settings/managed-resource-visibility': {
      body: { managedResourceVisibility: { defaultVisibility: 'visible' } },
    },
    'PUT /api/ec2/settings/managed-resource-visibility': { status: 204 },
    ...overrides,
  });
}

describe('Ec2SettingsPage', () => {
  it('should show the data protection settings as the console words them', async () => {
    // Arrange
    mockSettingsApi();

    // Act
    renderApp(ec2Paths.settings);

    // Assert
    expect(await screen.findByText('Always encrypt new EBS volumes')).toBeInTheDocument();
    expect(screen.getByText('alias/aws/ebs')).toBeInTheDocument();
    expect(screen.getByText('New public sharing blocked')).toBeInTheDocument();
    expect(screen.getByText('Not blocked')).toBeInTheDocument();
    expect(
      screen.getByText('Users can publicly share snapshots in this Region.'),
    ).toBeInTheDocument();
    expect(screen.getByText('V2 only (token required)')).toBeInTheDocument();
    expect(screen.getAllByText('No preference')).toHaveLength(2);
  });

  it('should turn on EBS encryption by default', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(ec2Paths.settings);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Manage EBS encryption' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /Enable/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Update EBS encryption' }));

    // Assert
    expect(await screen.findByText('Successfully updated EBS encryption.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', '/api/ec2/settings/ebs-encryption')).toEqual([
      { enabled: true },
    ]);
  });

  it('should offer to save a setting only when it changed', async () => {
    // Arrange
    const user = userEvent.setup();
    mockSettingsApi();
    renderApp(ec2Paths.settings);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Manage EBS encryption' }));
    const dialog = within(screen.getByRole('dialog'));
    const save = dialog.getByRole('button', { name: 'Update EBS encryption' });
    const states = [save.hasAttribute('disabled')];
    await user.click(dialog.getByRole('checkbox', { name: /Enable/ }));
    states.push(save.hasAttribute('disabled'));
    await user.click(dialog.getByRole('checkbox', { name: /Enable/ }));
    states.push(save.hasAttribute('disabled'));

    // Assert
    expect(states).toEqual([true, false, true]);
  });

  it('should block all public access to snapshots', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(ec2Paths.settings);

    // Act
    await user.click(
      await screen.findByRole('button', { name: 'Manage Block public access for EBS snapshots' }),
    );
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /Block public access/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Update' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated block public access for EBS snapshots.'),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', '/api/ec2/settings/snapshot-block-public-access'),
    ).toEqual([{ state: 'block-all-sharing' }]);
  });

  it('should clear the hop limit to no preference', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(ec2Paths.settings);
    await user.click(await screen.findByRole('button', { name: 'Manage IMDS defaults' }));
    const dialog = screen.getByRole('dialog');

    // Act
    fireEvent.change(within(dialog).getByRole('spinbutton'), { target: { value: '' } });
    await user.click(within(dialog).getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText('Successfully updated IMDS defaults.')).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', '/api/ec2/settings/instance-metadata-defaults'),
    ).toEqual([{ httpPutResponseHopLimit: null }]);
  });

  it('should show why a setting was refused in its dialog and keep the input', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The hop limit is not supported.';
    mockSettingsApi({
      'PUT /api/ec2/settings/instance-metadata-defaults': {
        status: 400,
        body: errorBody('InvalidParameterValue', message),
      },
    });
    renderApp(ec2Paths.settings);
    await user.click(await screen.findByRole('button', { name: 'Manage IMDS defaults' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Manage IMDS defaults' }));
    fireEvent.change(dialog.getByRole('spinbutton'), { target: { value: '7' } });

    // Act
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    await expectErrorInDialog('Manage IMDS defaults', {
      header: 'Failed to update IMDS defaults',
      message,
    });
    expect(dialog.getByRole('spinbutton')).toHaveValue(7);
  });

  describe('when the URL names a tab', () => {
    it('should open that tab', async () => {
      // Arrange
      mockSettingsApi();

      // Act
      renderApp(settingsPath('serial-console'));

      // Assert
      expect(await screen.findByText('Prevented')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'EC2 Serial Console' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });

    it('should open the first tab when the name is not a tab', async () => {
      // Arrange
      mockSettingsApi();

      // Act
      renderApp(`${ec2Paths.settings}?tab=allowed-amis`);

      // Assert
      expect(await screen.findByText('Always encrypt new EBS volumes')).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: 'Data protection and security' })).toHaveAttribute(
        'aria-selected',
        'true',
      );
    });
  });

  it('should allow EC2 Serial Console access', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(ec2Paths.settings);
    await user.click(await screen.findByRole('tab', { name: 'EC2 Serial Console' }));
    expect(await screen.findByText('Prevented')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Manage EC2 Serial Console access' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('checkbox', { name: /Allow/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Update' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated EC2 Serial Console access.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', '/api/ec2/settings/serial-console')).toEqual([
      { enabled: true },
    ]);
  });

  it('should change the default credit specification of one family', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(ec2Paths.settings);
    await user.click(await screen.findByRole('tab', { name: 'Default credit specification' }));
    expect(await screen.findByText('Unlimited')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('button', { name: 'Manage default credit specification' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: /t3/ }));
    await user.click(within(dialog).getByRole('option', { name: 'Standard' }));
    await user.click(within(dialog).getByRole('button', { name: 'Update' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated the default credit specification.'),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', '/api/ec2/settings/credit-specifications/t3'),
    ).toEqual([{ cpuCredits: 'standard' }]);
  });

  it('should put the saved families back when a later one is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi({
      'PUT /api/ec2/settings/credit-specifications/t2': { status: 204 },
      'PUT /api/ec2/settings/credit-specifications/t3': {
        status: 400,
        body: errorBody('InvalidParameterValue', 'The family is not supported.'),
      },
    });
    renderApp(settingsPath('credit-specification'));
    await user.click(
      await screen.findByRole('button', { name: 'Manage default credit specification' }),
    );
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('button', { name: /t2/ }));
    await user.click(dialog.getByRole('option', { name: 'Unlimited' }));
    await user.click(dialog.getByRole('button', { name: /t3/ }));
    await user.click(dialog.getByRole('option', { name: 'Standard' }));

    // Act
    await user.click(dialog.getByRole('button', { name: 'Update' }));

    // Assert
    expect(await screen.findByText(/The family is not supported\./)).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'PUT', '/api/ec2/settings/credit-specifications/t2'),
    ).toEqual([{ cpuCredits: 'unlimited' }, { cpuCredits: 'standard' }]);
  });

  it('should enable Allowed AMIs with criteria typed as JSON', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(settingsPath('allowed-images'));

    // Act
    expect(await screen.findByText('Audit mode')).toBeInTheDocument();
    expect(screen.getByText(/does not enforce it/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Manage Allowed AMIs' }));
    const dialog = screen.getByRole('dialog');
    const update = within(dialog).getByRole('button', { name: 'Update' });
    const editor = within(dialog).getByLabelText('AMI criteria');
    fireEvent.change(editor, { target: { value: '{"ImageCriteria": "amazon"}' } });
    expect(update).toBeDisabled();
    fireEvent.change(editor, {
      target: { value: '{"ImageCriteria": [{"ImageProviders": ["none"]}]}' },
    });
    await user.click(within(dialog).getByRole('radio', { name: /^Enabled/ }));
    await user.click(update);

    // Assert
    expect(await screen.findByText('Successfully updated Allowed AMIs.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', '/api/ec2/settings/allowed-images')).toEqual([
      {
        loaded: { state: 'audit-mode', imageCriteria: [{ ImageProviders: ['amazon'] }] },
        state: 'enabled',
        imageCriteria: [{ ImageProviders: ['none'] }],
      },
    ]);
  });

  it('should show the current Allowed AMIs after a save that came too late', async () => {
    // Arrange
    const user = userEvent.setup();
    let state = 'audit-mode';
    const imageCriteria = [{ ImageProviders: ['amazon'] }];
    mockSettingsApi({
      '/api/ec2/settings/allowed-images': () => ({
        body: { allowedImages: { state, imageCriteria } },
      }),
      'PUT /api/ec2/settings/allowed-images': {
        status: 409,
        body: errorBody('ChangedSinceOpened', 'The Allowed AMIs settings changed.'),
      },
    });
    renderApp(settingsPath('allowed-images'));
    expect(await screen.findByText('Audit mode')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Manage Allowed AMIs' }));
    const dialog = within(screen.getByRole('dialog'));
    await user.click(dialog.getByRole('radio', { name: /^Enabled/ }));
    state = 'disabled';

    // Act
    await user.click(dialog.getByRole('button', { name: 'Update' }));
    await screen.findByText('The Allowed AMIs settings changed.');
    await user.click(dialog.getByRole('button', { name: 'Cancel' }));

    // Assert
    await waitFor(() => expect(screen.queryByText('Audit mode')).not.toBeInTheDocument());
  });

  it('should hide managed resources by default', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockSettingsApi();
    renderApp(settingsPath('managed-resources'));

    // Act
    await user.click(
      await screen.findByRole('button', { name: 'Modify managed resource visibility' }),
    );
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: /^Hidden/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Modify visibility' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated managed resource visibility.'),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', '/api/ec2/settings/managed-resource-visibility'),
    ).toEqual([{ defaultVisibility: 'hidden' }]);
  });
});
