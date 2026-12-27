import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type { CreationTemplate } from './creation-templates-queries';

const PAGE_PATH = '/ecr/private-registry/features-settings/creation-templates';
const TEMPLATES_URL = '/api/ecr/registry/creation-templates';
const TEAM_URL = `${TEMPLATES_URL}/team%2Fweb`;

const teamTemplate: CreationTemplate = {
  prefix: 'team/web',
  description: 'Web team',
  appliedFor: ['PULL_THROUGH_CACHE'],
  tagMutability: 'IMMUTABLE',
  exclusionFilters: ['latest*'],
  encryptionType: 'AES256',
  kmsKey: null,
  repositoryPolicy: null,
  lifecyclePolicy: '{"rules":[]}',
  tags: { team: 'web' },
  createdAt: '2026-12-23T10:00:00.000Z',
  updatedAt: '2026-12-23T10:00:00.000Z',
};
const rootTemplate: CreationTemplate = {
  ...teamTemplate,
  prefix: 'ROOT',
  description: '',
  appliedFor: ['REPLICATION'],
  tagMutability: 'MUTABLE',
  exclusionFilters: [],
};

const TAKEN = {
  [`POST ${TEMPLATES_URL}`]: {
    status: 409,
    body: errorBody('TemplateAlreadyExistsException', 'The template exists.'),
  },
};

function mockTemplates(extra: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [TEMPLATES_URL]: { body: { creationTemplates: [teamTemplate, rootTemplate] } },
    [`POST ${TEMPLATES_URL}`]: { status: 201, body: { creationTemplate: teamTemplate } },
    [TEAM_URL]: { body: { creationTemplate: teamTemplate } },
    [`PUT ${TEAM_URL}`]: { status: 204 },
    [`DELETE ${TEAM_URL}`]: { status: 204 },
    ...extra,
  });
}

describe('repository creation templates', () => {
  it('should list the templates', async () => {
    // Arrange
    mockTemplates();

    // Act
    renderApp(PAGE_PATH);

    // Assert
    const row = (await screen.findByRole('link', { name: 'team/web' })).closest('tr')!;
    expect(within(row).getByText('Pull through cache')).toBeInTheDocument();
    expect(within(row).getByText('Immutable + Exclusions')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Any prefix (ROOT)' })).toBeInTheDocument();
  });

  it('should create a template for any prefix', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTemplates();
    renderApp(`${PAGE_PATH}/create`);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create template' }));
    expect(await screen.findByText('Enter a prefix.')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /^Any prefix in your ECR registry/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Create on push/ }));
    fireEvent.change(await screen.findByLabelText('Lifecycle policy'), {
      target: { value: '{"rules":[]}' },
    });
    await user.click(screen.getByRole('button', { name: 'Create template' }));

    // Assert
    expect(
      await screen.findByText('Successfully created creation template ROOT.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', TEMPLATES_URL)).toEqual([
      {
        prefix: 'ROOT',
        description: '',
        appliedFor: ['PULL_THROUGH_CACHE', 'REPLICATION'],
        tagMutability: 'MUTABLE',
        exclusionFilters: [],
        encryptionType: 'AES256',
        repositoryPolicy: null,
        lifecyclePolicy: '{"rules":[]}',
        tags: {},
      },
    ]);
  });

  it('should not offer dual-layer encryption for a new template, which ECR refuses', async () => {
    // Arrange
    mockTemplates();

    // Act
    renderApp(`${PAGE_PATH}/create`);

    // Assert
    expect(await screen.findByRole('radio', { name: /^AWS KMS/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /dual-layer/ })).not.toBeInTheDocument();
  });

  it('should show a taken prefix on its field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTemplates(TAKEN);
    renderApp(`${PAGE_PATH}/create`);
    const prefix = await screen.findByRole('textbox', { name: 'Prefix' });
    await user.type(prefix, 'team/web');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create template' }));

    // Assert
    expect(
      await screen.findByText('A template with this prefix already exists.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(prefix).toHaveFocus());
  });

  it('should show in a flash that any prefix already has a template, as it has no field', async () => {
    // Arrange
    const user = userEvent.setup();
    mockTemplates(TAKEN);
    renderApp(`${PAGE_PATH}/create`);
    await user.click(
      await screen.findByRole('radio', { name: /^Any prefix in your ECR registry/ }),
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create template' }));

    // Assert
    expect(await screen.findByText('Failed to create creation template')).toBeInTheDocument();
    expect(screen.getByText('The template exists.')).toBeInTheDocument();
  });

  it('should clear the settings that were removed on the edit page', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTemplates();
    renderApp(`${PAGE_PATH}/edit/team%2Fweb`);
    const description = await screen.findByRole('textbox', { name: 'Description - optional' });

    // Act
    await user.clear(description);
    await user.click(screen.getByRole('button', { name: 'Remove filter latest*' }));
    await user.click(screen.getByRole('button', { name: 'Remove' }));
    fireEvent.change(screen.getByLabelText('Lifecycle policy'), { target: { value: '' } });
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated creation template team/web.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TEAM_URL)).toEqual([
      {
        description: '',
        appliedFor: ['PULL_THROUGH_CACHE'],
        tagMutability: 'IMMUTABLE',
        exclusionFilters: [],
        encryptionType: 'AES256',
        repositoryPolicy: null,
        lifecyclePolicy: null,
        tags: {},
        loaded: teamTemplate,
      },
    ]);
  });

  it('should keep what was typed when the template changed elsewhere, and replace it on the next save', async () => {
    // Arrange
    const user = userEvent.setup();
    const changedTemplate: CreationTemplate = { ...teamTemplate, tags: { team: 'theirs' } };
    let hasChanged = false;
    const fetchMock = mockTemplates({
      [TEAM_URL]: () => ({
        body: { creationTemplate: hasChanged ? changedTemplate : teamTemplate },
      }),
      [`PUT ${TEAM_URL}`]: () => {
        if (hasChanged) return { status: 204 };
        hasChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed.') };
      },
    });
    renderApp(`${PAGE_PATH}/edit/team%2Fweb`);
    const description = await screen.findByRole('textbox', { name: 'Description - optional' });
    await user.type(description, ' 2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('The creation template changed since you opened this page'),
    ).toBeInTheDocument();
    expect(description).toHaveValue('Web team 2');
    expect(screen.queryByText('Failed to update creation template')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(
      await screen.findByText('Successfully updated creation template team/web.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TEAM_URL)).toMatchObject([
      { description: 'Web team 2', loaded: teamTemplate },
      { description: 'Web team 2', loaded: changedTemplate },
    ]);
  });

  it('should keep what was typed when the template was deleted elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const notFound = {
      status: 404,
      body: errorBody('TemplateNotFoundException', 'The creation template team/web is gone.'),
    };
    mockTemplates({
      [TEAM_URL]: () => (isDeleted ? notFound : { body: { creationTemplate: teamTemplate } }),
      [`PUT ${TEAM_URL}`]: () => {
        isDeleted = true;
        return notFound;
      },
    });
    renderApp(`${PAGE_PATH}/edit/team%2Fweb`);
    const description = await screen.findByRole('textbox', { name: 'Description - optional' });
    await user.type(description, ' 2');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('The creation template team/web is gone.')).toBeInTheDocument();
    expect(description).toHaveValue('Web team 2');
  });

  it('should edit a template with dual-layer encryption and keep its key', async () => {
    // Arrange
    const user = userEvent.setup();
    const kmsKey = 'arn:aws:kms:us-east-1:000000000000:key/key-1';
    const template: CreationTemplate = { ...teamTemplate, encryptionType: 'KMS_DSSE', kmsKey };
    const fetchMock = mockTemplates({
      [TEMPLATES_URL]: { body: { creationTemplates: [template] } },
      [TEAM_URL]: { body: { creationTemplate: template } },
      '/api/kms/keys': { body: { keys: [] } },
    });
    renderApp(PAGE_PATH);
    expect(await screen.findByText('AWS KMS (dual-layer)')).toBeInTheDocument();

    // Act
    await user.click(screen.getByRole('link', { name: 'team/web' }));
    expect(await screen.findByRole('radio', { name: /^AWS KMS \(dual-layer\)/ })).toBeChecked();
    expect(screen.getByRole('combobox', { name: 'AWS KMS key' })).toHaveValue(kmsKey);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(
      await screen.findByText('Successfully updated creation template team/web.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TEAM_URL)[0]).toMatchObject({
      encryptionType: 'KMS_DSSE',
      kmsKey,
    });
  });

  it('should say when the template to edit does not exist', async () => {
    // Arrange
    mockTemplates({
      [TEAM_URL]: { status: 404, body: errorBody('TemplateNotFoundException', 'missing') },
    });

    // Act
    renderApp(`${PAGE_PATH}/edit/team%2Fweb`);

    // Assert
    expect(await screen.findByText('Creation template not found')).toBeInTheDocument();
  });

  it('should delete the selected template', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockTemplates();
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('radio', { name: 'Select team/web' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete creation template' });
    await user.type(within(dialog).getByPlaceholderText('delete'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Creation template team/web was deleted.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', TEAM_URL)).toHaveLength(1);
  });
});
