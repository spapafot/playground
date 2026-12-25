import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  bundle,
  BUNDLE_ID,
  bundleVersion,
  COMPONENT_ID,
  VERSION_ID,
} from '../tools-test-data';

const PAGE = '/bedrock-agentcore/gateways/configuration-bundles/create';

describe('Configuration bundle pages', () => {
  it('should list the bundles on the Configuration bundles tab and delete one', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [API.bundles]: () => ({ body: { configurationBundles: isDeleted ? [] : [bundle()] } }),
      [`DELETE ${API.bundle(BUNDLE_ID)}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp('/bedrock-agentcore/gateways?tab=configuration-bundles');
    await user.click(
      await screen.findByRole('radio', { name: 'Select lc_agentcore_tools_bundle' }),
    );
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete lc_agentcore_tools_bundle?' });

    // Act
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText('Configuration bundle lc_agentcore_tools_bundle deleted.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.bundle(BUNDLE_ID))).toHaveLength(1);
  });

  it('should offer nothing for a selected bundle that was deleted elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [API.bundles]: () => ({ body: { configurationBundles: isDeleted ? [] : [bundle()] } }),
      [`DELETE ${API.bundle(BUNDLE_ID)}`]: () => {
        isDeleted = true;
        return { status: 404, body: errorBody('ResourceNotFoundException', 'No such bundle') };
      },
    });
    renderApp('/bedrock-agentcore/gateways?tab=configuration-bundles');
    await user.click(
      await screen.findByRole('radio', { name: 'Select lc_agentcore_tools_bundle' }),
    );
    expect(screen.getByRole('button', { name: 'Edit' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = within(await screen.findByRole('dialog'));

    // Act: the failed delete refreshes the list
    await user.type(dialog.getByRole('textbox'), 'delete');
    await user.click(dialog.getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('No such bundle')).toBeVisible();
    expect(await screen.findByText('No configuration bundles found')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Delete' })).toBeDisabled();
  });

  it('should refuse an identifier used twice and a configuration that is not an object', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter name'), 'lc_bundle');
    await user.type(screen.getByLabelText('Component identifier 1'), COMPONENT_ID);
    await user.click(screen.getByRole('button', { name: 'Add component' }));
    await user.type(screen.getByLabelText('Component identifier 2'), COMPONENT_ID);
    fireEvent.change(screen.getByLabelText('Configuration of component 2'), {
      target: { value: '[1, 2]' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create configuration bundle' }));

    // Assert
    expect(screen.getByText('Each component identifier can be used once.')).toBeVisible();
    expect(screen.getByText('Enter the configuration as a JSON object.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.bundles)).toHaveLength(0);
  });

  it('should create a bundle and show its components and current version', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${API.bundles}`]: { status: 201, body: { configurationBundle: bundle() } },
      [API.bundle(BUNDLE_ID)]: { body: { configurationBundle: bundle() } },
      [API.bundleVersions(BUNDLE_ID)]: { body: { versions: [bundleVersion()] } },
      [API.readTags(bundle().arn)]: { body: { tags: { team: 'support' } } },
    });
    renderApp(PAGE);
    await user.type(await screen.findByPlaceholderText('Enter name'), 'lc_agentcore_tools_bundle');
    await user.type(screen.getByPlaceholderText('Enter commit message'), 'First version');
    await user.type(screen.getByLabelText('Component identifier 1'), COMPONENT_ID);
    fireEvent.change(screen.getByLabelText('Configuration of component 1'), {
      target: { value: '{"model": "fast"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.type(screen.getByPlaceholderText('Enter value'), 'support');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create configuration bundle' }));

    // Assert
    expect(
      await screen.findByText('Configuration bundle lc_agentcore_tools_bundle created.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.bundles)).toEqual([
      {
        name: 'lc_agentcore_tools_bundle',
        commitMessage: 'First version',
        components: [{ id: COMPONENT_ID, configuration: '{"model": "fast"}' }],
        tags: { team: 'support' },
      },
    ]);
    expect(await screen.findByRole('row', { name: 'team support' })).toBeVisible();
    expect(
      await screen.findByRole('heading', { level: 1, name: 'lc_agentcore_tools_bundle' }),
    ).toBeVisible();
    expect(await screen.findByRole('rowheader', { name: VERSION_ID })).toBeVisible();
    expect(screen.getAllByText(COMPONENT_ID).length).toBeGreaterThan(0);
  });
});
