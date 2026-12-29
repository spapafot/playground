import { fireEvent, screen, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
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

const button = (name: string) => screen.getByRole('button', { name });
const typeTile = (type: string, position: number) =>
  screen.getAllByRole('radio', { name: new RegExp(`^${type}`) })[position - 1]!;

/** Typing a long text key by key takes seconds in a form of this size. */
async function fill(user: UserEvent, field: HTMLElement, text: string): Promise<void> {
  await user.click(field);
  await user.paste(text);
}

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
    const dialog = await screen.findByRole('dialog', { name: 'Delete lc_agentcore_tools_bundle' });

    // Act
    await fill(user, within(dialog).getByRole('textbox'), 'delete');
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
    await fill(user, dialog.getByRole('textbox'), 'delete');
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
    await fill(user, await screen.findByPlaceholderText('Enter name'), 'lc_bundle');
    await user.click(typeTile('Custom', 1));
    await fill(user, screen.getByLabelText('Custom configuration name of component 1'), 'prompts');
    await user.click(button('Add another component'));
    await user.click(typeTile('Custom', 2));
    await fill(user, screen.getByLabelText('Custom configuration name of component 2'), 'prompts');
    fireEvent.change(screen.getByLabelText('Definition of component 2'), {
      target: { value: '[1, 2]' },
    });

    // Act
    await user.click(button('Create configuration bundle'));

    // Assert
    expect(screen.getByText('This component is in the bundle already.')).toBeVisible();
    expect(screen.getByText('Enter the configuration as a JSON object.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.bundles)).toHaveLength(0);
  });

  it('should check what identifies a component by its type', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(PAGE);
    await fill(user, await screen.findByPlaceholderText('Enter name'), 'lc_bundle');
    const create = button('Create configuration bundle');

    // Act and assert
    await user.click(create);
    expect(screen.getByText('Choose an agent or enter its ARN.')).toBeVisible();
    await fill(user, screen.getByRole('combobox', { name: 'Agent' }), COMPONENT_ID);
    await user.click(create);
    expect(screen.getByText('Choose an agent or enter its ARN.')).toBeVisible();
    await user.click(typeTile('Custom', 1));
    const name = screen.getByLabelText('Custom configuration name of component 1');
    expect(name).toHaveValue('');
    await fill(user, name, 'two words');
    expect(screen.getAllByText(/^Valid characters are a-z, A-Z, 0-9/)).toHaveLength(2);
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
    await fill(user, await screen.findByPlaceholderText('Enter name'), 'lc_agentcore_tools_bundle');
    await fill(user, screen.getByPlaceholderText('Enter commit message'), 'First version');
    await user.click(typeTile('Gateway', 1));
    await fill(user, screen.getByRole('combobox', { name: 'Gateway' }), COMPONENT_ID);
    fireEvent.change(screen.getByLabelText('Definition of component 1'), {
      target: { value: '{"model": "fast"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await fill(user, screen.getByPlaceholderText('Enter key'), 'team');
    await fill(user, screen.getByPlaceholderText('Enter value'), 'support');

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
