import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  ACCOUNT_ARN,
  API,
  bundle,
  BUNDLE_ID,
  bundleVersion,
  COMPONENT_ID,
  VERSION_ID,
} from '../tools-test-data';
import type { ConfigurationBundle } from '../tools-types';

const DETAILS_PAGE = `/bedrock-agentcore/gateways/configuration-bundles/${BUNDLE_ID}`;
const BUNDLE = API.bundle(BUNDLE_ID);
const OTHER_ID = `${ACCOUNT_ARN}:gateway/lc-other`;
const NEXT_VERSION_ID = '68d191e3-06dc-4bf6-8878-a8a3783d8c17';
const loaded = { versionId: VERSION_ID };

const TWO_COMPONENTS = bundle({
  components: [
    { id: COMPONENT_ID, configuration: '{"model":"fast"}' },
    { id: OTHER_ID, configuration: '{"id":12345678901234567890,"limit":5}' },
  ],
});

function mockBundle(stored: ConfigurationBundle) {
  return mockApi({
    [BUNDLE]: { body: { configurationBundle: stored } },
    [`PATCH ${BUNDLE}`]: { body: { configurationBundle: stored } },
    [API.bundleVersions(BUNDLE_ID)]: { body: { versions: [bundleVersion()] } },
  });
}

async function openForm(): Promise<void> {
  renderApp(`${DETAILS_PAGE}/edit`);
  await screen.findByRole('textbox', { name: 'Name' });
}

const save = () => screen.getByRole('button', { name: 'Create as new version' });

/** The dialog that asks for the commit message. */
async function commit(user: UserEvent, message: string): Promise<void> {
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Create new version in a branch' }),
  );
  if (message) await user.type(dialog.getByRole('textbox', { name: 'Commit message' }), message);
  await user.click(dialog.getByRole('button', { name: 'Create' }));
}

describe('Edit configuration bundle', () => {
  it('should ask for a commit message and send only the changed component', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBundle(TWO_COMPONENTS);
    await openForm();
    fireEvent.change(screen.getByLabelText('Definition of component 2'), {
      target: { value: '{"limit": 9}' },
    });

    // Act and assert
    await user.click(save());
    await commit(user, '');
    expect(screen.getByText('Enter a commit message.')).toBeVisible();
    expect(screen.getByText('Mainline')).toBeVisible();
    await commit(user, 'Raise the limit');
    await screen.findByText('Configuration bundle lc_agentcore_tools_bundle updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', BUNDLE)).toEqual([
      {
        components: { set: [{ id: OTHER_ID, configuration: '{"limit": 9}' }], remove: [] },
        commitMessage: 'Raise the limit',
        loaded,
      },
    ]);
  });

  it('should send a component that was removed by its identifier', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBundle(TWO_COMPONENTS);
    await openForm();

    // Act
    await user.click(screen.getByRole('button', { name: 'Remove component 1' }));
    await user.click(save());
    await commit(user, 'Remove');

    // Assert
    await screen.findByText('Configuration bundle lc_agentcore_tools_bundle updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', BUNDLE)).toEqual([
      { components: { set: [], remove: [COMPONENT_ID] }, commitMessage: 'Remove', loaded },
    ]);
  });

  it('should put the stored definition back, and keep a name that the form would refuse', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBundle(
      bundle({ components: [{ id: 'my prompts', configuration: '{"tone":"short"}' }] }),
    );
    await openForm();
    const definition = screen.getByLabelText('Definition of component 1');
    fireEvent.change(definition, { target: { value: '{"tone": "long"}' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Reset the definition of component 1' }));
    expect(definition).toHaveValue('{\n  "tone": "short"\n}');
    await user.clear(screen.getByRole('textbox', { name: 'Name' }));
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'prompts');
    await user.click(save());
    await commit(user, 'Rename');

    // Assert
    await screen.findByText(/^Configuration bundle .* updated\.$/);
    expect(getRequestBodies(fetchMock, 'PATCH', BUNDLE)).toEqual([
      { name: 'prompts', commitMessage: 'Rename', loaded },
    ]);
  });

  it('should send nothing when only the layout of a configuration differs', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBundle(TWO_COMPONENTS);
    await openForm();

    // Act
    fireEvent.change(screen.getByLabelText('Definition of component 1'), {
      target: { value: '{"model":"fast"}' },
    });
    await user.click(save());

    // Assert
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Create as new version' })).toBeNull(),
    );
    expect(getRequestBodies(fetchMock, 'PATCH', BUNDLE)).toEqual([]);
  });

  it('should name a component that was removed elsewhere and that a save brings back', async () => {
    // Arrange
    const user = userEvent.setup();
    const [kept] = TWO_COMPONENTS.components;
    const newer = bundle({ versionId: NEXT_VERSION_ID, components: [kept!] });
    const fetchMock = mockApi({
      [API.bundleVersions(BUNDLE_ID)]: { body: { versions: [] } },
      ...changedElsewhere({
        read: BUNDLE,
        save: `PATCH ${BUNDLE}`,
        before: { configurationBundle: TWO_COMPONENTS },
        after: { configurationBundle: newer },
        saved: { status: 200, body: { configurationBundle: newer } },
      }),
    });
    await openForm();
    fireEvent.change(screen.getByLabelText('Definition of component 2'), {
      target: { value: '{"limit": 9}' },
    });

    // Act
    await user.click(save());
    await commit(user, 'Raise the limit');
    expect(await screen.findByText(`Component ${OTHER_ID}: none`)).toBeVisible();
    await user.click(save());
    await commit(user, '');

    // Assert
    await screen.findByText('Configuration bundle lc_agentcore_tools_bundle updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', BUNDLE).at(-1)).toMatchObject({
      components: { set: [{ id: OTHER_ID, configuration: '{"limit": 9}' }], remove: [] },
    });
  });

  it('should keep every digit of a number, and refuse one that the service would round', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockBundle(TWO_COMPONENTS);
    await openForm();
    const configuration = screen.getByLabelText('Definition of component 2');
    expect(configuration).toHaveValue('{\n  "id": 12345678901234567890,\n  "limit": 5\n}');
    const change = (value: string) => fireEvent.change(configuration, { target: { value } });

    // Act
    change('{"id":123456789012345678901}');
    await user.click(save());
    expect(
      screen.getByText(/cannot keep every digit of 123456789012345678901\. Use fewer digits/),
    ).toBeVisible();
    change('{"id":12345678901234567891,"limit":5}');
    await user.click(save());
    await commit(user, 'Another ID');

    // Assert
    await screen.findByText('Configuration bundle lc_agentcore_tools_bundle updated.');
    expect(getRequestBodies(fetchMock, 'PATCH', BUNDLE)).toMatchObject([
      {
        components: {
          set: [{ id: OTHER_ID, configuration: '{"id":12345678901234567891,"limit":5}' }],
        },
      },
    ]);
  });

  it('should say that a stored description cannot be removed', async () => {
    const user = userEvent.setup();
    mockBundle(bundle({ description: 'Models' }));
    await openForm();
    await user.clear(screen.getByRole('textbox', { name: /Description/ }));
    await user.click(save());
    expect(
      screen.getByText('The service cannot remove a description. Enter another one.'),
    ).toBeVisible();
  });

  it('should put the changes on top of a version that was made elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const newer = bundle({
      name: 'renamed_elsewhere',
      versionId: NEXT_VERSION_ID,
      components: [
        { id: OTHER_ID, configuration: '{"limit":7,"id":12345678901234567890}' },
        { id: COMPONENT_ID, configuration: '{"model":"slow"}' },
      ],
    });
    const fetchMock = mockApi({
      [API.bundleVersions(BUNDLE_ID)]: { body: { versions: [] } },
      ...changedElsewhere({
        read: BUNDLE,
        save: `PATCH ${BUNDLE}`,
        before: { configurationBundle: TWO_COMPONENTS },
        after: { configurationBundle: newer },
        saved: { status: 200, body: { configurationBundle: newer } },
      }),
    });
    await openForm();
    fireEvent.change(screen.getByLabelText('Definition of component 2'), {
      target: { value: '{"limit": 9}' },
    });

    // Act
    await user.click(save());
    await commit(user, 'Raise the limit');
    await screen.findByText(`Component ${OTHER_ID}: {"id":12345678901234567890,"limit":7}`);

    // Assert
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('renamed_elsewhere');
    expect(screen.getByLabelText('Definition of component 1')).toHaveValue('{"limit": 9}');
    expect(screen.getByLabelText('Definition of component 2')).toHaveValue(
      '{\n  "model": "slow"\n}',
    );
    await user.click(save());
    await commit(user, '');
    await screen.findByText('Configuration bundle renamed_elsewhere updated.');
    const components = { set: [{ id: OTHER_ID, configuration: '{"limit": 9}' }], remove: [] };
    expect(getRequestBodies(fetchMock, 'PATCH', BUNDLE)).toEqual([
      { components, commitMessage: 'Raise the limit', loaded },
      { components, commitMessage: 'Raise the limit', loaded: { versionId: NEXT_VERSION_ID } },
    ]);
  });
});

describe('Versions of a configuration bundle', () => {
  it('should list the versions of each branch, the newest first, and open one', async () => {
    // Arrange
    const user = userEvent.setup();
    const newer = {
      ...bundleVersion(),
      versionId: NEXT_VERSION_ID,
      versionCreatedAt: '2026-12-21T10:00:00.000Z',
      components: [{ id: OTHER_ID, configuration: '{"limit":9}' }],
      lineage: {
        ...bundleVersion().lineage,
        commitMessage: 'Raise the limit',
        parentVersionIds: [VERSION_ID],
      },
    };
    mockApi({
      [BUNDLE]: { body: { configurationBundle: bundle() } },
      [API.bundleVersions(BUNDLE_ID)]: { body: { versions: [bundleVersion(), newer] } },
      [API.bundleVersion(BUNDLE_ID, NEXT_VERSION_ID)]: { body: { version: newer } },
    });
    renderApp(DETAILS_PAGE);
    const link = await screen.findByRole('link', { name: NEXT_VERSION_ID });
    const rows = screen.getAllByRole('row').filter((row) => within(row).queryByRole('link'));
    expect(rows.map((row) => within(row).getByRole('link').textContent)).toEqual([
      NEXT_VERSION_ID,
      VERSION_ID,
    ]);

    expect(screen.getByRole('heading', { name: /^Branches ?\(1\)/ })).toBeVisible();
    expect(screen.getByRole('row', { name: /Mainline/ })).toBeVisible();

    // Act
    await user.click(link);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: NEXT_VERSION_ID })).toBeVisible();
    expect(await screen.findByLabelText(`Configuration of ${OTHER_ID}`)).toHaveTextContent('9');
    expect(screen.getByRole('link', { name: VERSION_ID })).toBeVisible();
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(breadcrumbs.getByRole('link', { name: 'Gateways' })).toHaveAttribute(
      'href',
      '/bedrock-agentcore/gateways',
    );
    expect(breadcrumbs.getByRole('link', { name: 'Configuration bundles' })).toBeVisible();
    expect(breadcrumbs.getByRole('link', { name: bundle().name })).toBeVisible();
  });

  it('should keep the branches open or closed as the user left them during a search', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [BUNDLE]: { body: { configurationBundle: bundle() } },
      [API.bundleVersions(BUNDLE_ID)]: { body: { versions: [bundleVersion()] } },
    });
    renderApp(DETAILS_PAGE);
    const search = await screen.findByRole('searchbox', { name: 'Find branch or version' });
    const version = () => screen.queryByRole('link', { name: VERSION_ID });
    const setSearch = (value: string) => fireEvent.change(search, { target: { value } });
    expect(version()).toBeVisible();

    // Act and assert: a branch that the search left out comes back open
    setSearch('nothing');
    await waitFor(() => expect(version()).toBeNull());
    setSearch('');
    await waitFor(() => expect(version()).toBeVisible());
    // A closed one stays closed
    await user.click(screen.getByRole('button', { name: /^Hide the versions of/ }));
    expect(version()).toBeNull();
    setSearch('nothing');
    await waitFor(() => expect(screen.queryByRole('row', { name: /Mainline/ })).toBeNull());
    setSearch('');
    expect(await screen.findByRole('row', { name: /Mainline/ })).toBeVisible();
    expect(version()).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Show the versions of/ }));
    expect(version()).toBeVisible();
  });
});
