import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../../test/test-utils';
import {
  API,
  BLUEPRINT_ARN,
  BLUEPRINT_ID,
  createBlueprint,
  createBlueprintStage,
  createBlueprintSummary,
  createBlueprintVersion,
  createProjectSummary,
  PAGES,
  PHOTO_BLUEPRINT_ARN,
  PROJECT_ARN,
  SCHEMA,
} from '../build-assess-test-data';

const DRAFT = createBlueprintStage({
  stage: 'DEVELOPMENT',
  description: 'A draft',
  className: 'Draft',
  schema: '{"class":"Draft"}',
  kmsKeyId: 'lc-draft-key',
});
const LIVE_CONTENT = { schema: SCHEMA, kmsKeyId: null };
const DRAFT_CONTENT = { schema: DRAFT.schema, kmsKeyId: DRAFT.kmsKeyId };

/** A blueprint whose development stage was changed last. */
function createTwoStageBlueprint() {
  return createBlueprint({ stage: 'DEVELOPMENT', stages: [createBlueprintStage(), DRAFT] });
}

const PHOTO = createBlueprintSummary({
  arn: PHOTO_BLUEPRINT_ARN,
  id: '20980823-0000000000000008',
  name: 'lc-photo',
  type: 'IMAGE',
  description: null,
  className: null,
});

describe('BlueprintsPage', () => {
  it('should show the console empty state without the sample blueprints tab', async () => {
    // Arrange
    mockApi({ [API.blueprints]: { body: { blueprints: [] } } });

    // Act
    renderApp(PAGES.blueprints);

    // Assert
    expect(await screen.findByText('No custom blueprint created')).toBeVisible();
    expect(screen.getByRole('heading', { level: 1, name: 'Custom output setup' })).toBeVisible();
    expect(screen.queryByText('Sample blueprints')).toBeNull();
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveAttribute('aria-disabled', 'true');
    expect(document.title).toBe('Data Automation Blueprints | Amazon Bedrock | us-east-1');
  });

  it('should list each blueprint with its modality, description, id and class', async () => {
    // Arrange
    mockApi({ [API.blueprints]: { body: { blueprints: [createBlueprintSummary(), PHOTO] } } });

    // Act
    renderApp(PAGES.blueprints);

    // Assert
    const link = await screen.findByRole('link', { name: 'lc-invoice' });
    expect(link).toHaveAttribute('href', PAGES.blueprint(BLUEPRINT_ARN));
    const row = within(screen.getByRole('row', { name: /lc-invoice/ }));
    expect(row.getByText('DOCUMENT')).toBeInTheDocument();
    expect(row.getByText('An invoice')).toBeInTheDocument();
    expect(row.getByText(BLUEPRINT_ID)).toBeInTheDocument();
    expect(row.getByText('Invoice')).toBeInTheDocument();
    expect(within(screen.getByRole('row', { name: /lc-photo/ })).getAllByText('-')).toHaveLength(2);
  });

  it('should add the selected blueprints to an existing project', async () => {
    // Arrange
    const user = userEvent.setup();
    const addPath = `${API.project(PROJECT_ARN)}/blueprints`;
    const fetchMock = mockApi({
      [API.blueprints]: { body: { blueprints: [createBlueprintSummary(), PHOTO] } },
      [API.projects]: { body: { projects: [createProjectSummary()] } },
      [`POST ${addPath}`]: { status: 204 },
    });
    renderApp(PAGES.blueprints);
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-invoice' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select lc-photo' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add to project' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add to an existing project' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add to project' });
    await user.click(within(dialog).getByRole('button', { name: /Project/ }));
    await user.click(await within(dialog).findByRole('option', { name: /lc-invoices/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Add to project' }));

    // Assert
    expect(await screen.findByText('2 blueprints added to project lc-invoices.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', addPath)).toEqual([
      { blueprintArns: [BLUEPRINT_ARN, PHOTO_BLUEPRINT_ARN] },
    ]);
  });

  it('should show in the dialog why blueprints could not be added', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The project is being updated.';
    mockApi({
      [API.blueprints]: { body: { blueprints: [createBlueprintSummary()] } },
      [API.projects]: { body: { projects: [createProjectSummary()] } },
      [`POST ${API.project(PROJECT_ARN)}/blueprints`]: {
        status: 409,
        body: errorBody('ConflictException', message),
      },
    });
    renderApp(PAGES.blueprints);
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-invoice' }));
    await user.click(screen.getByRole('button', { name: 'Add to project' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add to an existing project' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add to project' });
    await user.click(within(dialog).getByRole('button', { name: /Project/ }));
    await user.click(await within(dialog).findByRole('option', { name: /lc-invoices/ }));

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Add to project' }));

    // Assert
    await expectErrorInDialog('Add to project', {
      header: 'Failed to add blueprints to the project',
      message,
    });
  });

  it('should open Create project with the selected blueprints for a new project', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [API.blueprints]: { body: { blueprints: [createBlueprintSummary(), PHOTO] } } });
    renderApp(PAGES.blueprints);
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-photo' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Add to project' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Add to a new project' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Create project' })).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Remove lc-photo' })).toBeInTheDocument();
  });

  it('should delete the selected blueprints after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [API.blueprints]: () => ({
        body: { blueprints: isDeleted ? [] : [createBlueprintSummary()] },
      }),
      [`DELETE ${API.blueprint(BLUEPRINT_ARN)}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(PAGES.blueprints);
    await user.click(await screen.findByRole('checkbox', { name: 'Select lc-invoice' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete blueprint lc-invoice?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Blueprint lc-invoice deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.blueprint(BLUEPRINT_ARN))).toHaveLength(1);
  });
});

describe('CreateBlueprintPage', () => {
  it('should show above the buttons why the blueprint was not created', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'A blueprint with this name already exists.';
    mockApi({
      [`POST ${API.blueprints}`]: { status: 409, body: errorBody('ConflictException', message) },
    });
    renderApp(`${PAGES.blueprints}/create`);
    await user.type(await screen.findByPlaceholderText('Enter a blueprint name'), 'lc-invoice');
    fireEvent.change(screen.getByLabelText('Blueprint schema'), { target: { value: SCHEMA } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create blueprint' }));

    // Assert
    const form = screen.getByRole('button', { name: 'Create blueprint' }).closest('form')!;
    expect((await within(form).findAllByText(message))[0]).toBeVisible();
    expect(screen.getByPlaceholderText('Enter a blueprint name')).toHaveValue('lc-invoice');
  });

  it('should refuse a schema that is not a JSON object', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(`${PAGES.blueprints}/create`);
    await user.type(await screen.findByPlaceholderText('Enter a blueprint name'), 'lc-invoice');
    fireEvent.change(screen.getByLabelText('Blueprint schema'), { target: { value: '[1, 2]' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create blueprint' }));

    // Assert
    expect(await screen.findByText('The schema must be a JSON object.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.blueprints)).toHaveLength(0);
  });

  it('should create an image blueprint with the schema and open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${API.blueprints}`]: {
        status: 201,
        body: { blueprint: createBlueprint({ type: 'IMAGE', latestVersion: null }) },
      },
      [API.blueprint(BLUEPRINT_ARN)]: { body: { blueprint: createBlueprint() } },
      [`${API.blueprint(BLUEPRINT_ARN)}/versions`]: { body: { versions: [] } },
    });
    renderApp(`${PAGES.blueprints}/create`);
    await user.type(await screen.findByPlaceholderText('Enter a blueprint name'), 'lc-invoice');
    await user.click(screen.getByRole('radio', { name: 'Image' }));
    fireEvent.change(screen.getByLabelText('Blueprint schema'), { target: { value: SCHEMA } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create blueprint' }));

    // Assert
    expect(await screen.findByText('Blueprint lc-invoice created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', API.blueprints)).toEqual([
      { name: 'lc-invoice', type: 'IMAGE', schema: SCHEMA },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-invoice' })).toBeVisible();
  });
});

describe('BlueprintDetailsPage', () => {
  it('should show the details, the schema and the versions', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [API.blueprint(BLUEPRINT_ARN)]: { body: { blueprint: createBlueprint() } },
      [`${API.blueprint(BLUEPRINT_ARN)}/versions`]: {
        body: { versions: [createBlueprintVersion(), createBlueprintVersion({ version: '1' })] },
      },
    });
    renderApp(PAGES.blueprint(BLUEPRINT_ARN));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Version 1' }));

    // Assert
    expect(screen.getByRole('heading', { level: 1, name: 'lc-invoice' })).toBeVisible();
    expect(screen.getByLabelText('lc-invoice schema')).toHaveTextContent('"class": "Invoice"');
    expect(screen.getByRole('heading', { name: /Versions/ })).toHaveTextContent('(2)');
    expect(await screen.findByRole('dialog', { name: 'Version 1 schema' })).toBeVisible();
  });

  it('should create a version and delete one', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const versionsPath = `${API.blueprint(BLUEPRINT_ARN)}/versions`;
    const fetchMock = mockApi({
      [API.blueprint(BLUEPRINT_ARN)]: lateRoute({ body: { blueprint: createBlueprint() } }),
      [versionsPath]: () => ({ body: { versions: isDeleted ? [] : [createBlueprintVersion()] } }),
      [`POST ${versionsPath}`]: {
        status: 201,
        body: { version: createBlueprintVersion({ version: '3' }) },
      },
      [`DELETE ${versionsPath}/2`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(PAGES.blueprint(BLUEPRINT_ARN));

    // Act
    await user.click(await screen.findByRole('button', { name: 'Create version' }));
    await user.click(await screen.findByRole('radio', { name: 'Select version 2' }));
    await user.click(screen.getByRole('button', { name: 'Delete version' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete version 2?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Version 3 of blueprint lc-invoice created.')).toBeVisible();
    expect(await screen.findByText('Version 2 of blueprint lc-invoice deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', versionsPath)).toEqual([{ stage: 'LIVE' }]);
    expect(getRequestBodies(fetchMock, 'DELETE', `${versionsPath}/2`)).toHaveLength(1);
  });

  it('should open the stage changed last and switch to the other one', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [API.blueprint(BLUEPRINT_ARN)]: { body: { blueprint: createTwoStageBlueprint() } },
      [`${API.blueprint(BLUEPRINT_ARN)}/versions`]: { body: { versions: [] } },
    });
    renderApp(PAGES.blueprint(BLUEPRINT_ARN));
    const draftSchema = (await screen.findByLabelText('lc-invoice schema')).textContent;
    const isKeyOfDraftShown = screen.queryByText('lc-draft-key') !== null;

    // Act
    await user.click(screen.getByRole('button', { name: 'Live stage' }));

    // Assert
    expect(draftSchema).toContain('Draft');
    expect(isKeyOfDraftShown).toBe(true);
    expect(screen.getByLabelText('lc-invoice schema')).toHaveTextContent('"class": "Invoice"');
    expect(screen.queryByText('lc-draft-key')).toBeNull();
    // Bedrock makes a version only of the stage that was changed last
    expect(screen.getByRole('button', { name: 'Create version' })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should create the other stage with a copy', async () => {
    // Arrange
    const user = userEvent.setup();
    const copyPath = `${API.blueprint(BLUEPRINT_ARN)}/stage-copies`;
    const fetchMock = mockApi({
      [API.blueprint(BLUEPRINT_ARN)]: { body: { blueprint: createBlueprint() } },
      [`${API.blueprint(BLUEPRINT_ARN)}/versions`]: { body: { versions: [] } },
      [`POST ${copyPath}`]: { body: { blueprint: createTwoStageBlueprint() } },
    });
    renderApp(PAGES.blueprint(BLUEPRINT_ARN));
    await user.click(await screen.findByRole('button', { name: 'Copy to Development' }));
    const dialog = await screen.findByRole('dialog', { name: 'Copy to the Development stage' });
    const isWarned = within(dialog).queryByText('This replaces the Development stage') !== null;

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Copy' }));

    // Assert
    expect(isWarned).toBe(false);
    expect(
      await screen.findByText('Blueprint lc-invoice copied to the Development stage.'),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', copyPath)).toEqual([
      {
        sourceStage: 'LIVE',
        targetStage: 'DEVELOPMENT',
        loaded: { source: LIVE_CONTENT, target: null },
      },
    ]);
  });

  it('should name what a copy replaces, also after a change made elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const copyPath = `${API.blueprint(BLUEPRINT_ARN)}/stage-copies`;
    const newerLive = createBlueprintStage({ schema: '{"class":"Newer"}', kmsKeyId: 'lc-new-key' });
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: `GET ${API.blueprint(BLUEPRINT_ARN)}`,
        save: `POST ${copyPath}`,
        before: { blueprint: createTwoStageBlueprint() },
        after: {
          blueprint: createBlueprint({ stage: 'DEVELOPMENT', stages: [newerLive, DRAFT] }),
        },
        saved: { status: 200, body: { blueprint: createTwoStageBlueprint() } },
      }),
      [`${API.blueprint(BLUEPRINT_ARN)}/versions`]: { body: { versions: [] } },
    });
    renderApp(PAGES.blueprint(BLUEPRINT_ARN));
    await user.click(await screen.findByRole('button', { name: 'Copy to Live' }));
    const dialog = await screen.findByRole('dialog', { name: 'Copy to the Live stage' });
    const textAtFirst = dialog.textContent;

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Copy' }));
    await within(dialog).findByText('The blueprint changed since you opened this dialog');
    const textAfterRefusal = dialog.textContent;
    await user.click(within(dialog).getByRole('button', { name: 'Copy' }));

    // Assert
    expect(textAtFirst).toContain('This replaces the Live stage');
    expect(textAtFirst).toContain('"class": "Invoice"');
    expect(textAfterRefusal).toContain('"class": "Newer"');
    expect(textAfterRefusal).toContain('Its schema is lost.');
    expect(textAfterRefusal).not.toMatch(/KMS key/);
    expect(await screen.findByText('Blueprint lc-invoice copied to the Live stage.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', copyPath)).toEqual([
      {
        sourceStage: 'DEVELOPMENT',
        targetStage: 'LIVE',
        loaded: { source: DRAFT_CONTENT, target: LIVE_CONTENT },
      },
      {
        sourceStage: 'DEVELOPMENT',
        targetStage: 'LIVE',
        loaded: {
          source: DRAFT_CONTENT,
          target: { schema: '{"class":"Newer"}', kmsKeyId: 'lc-new-key' },
        },
      },
    ]);
  });

  it('should save the tags', async () => {
    // Arrange
    const user = userEvent.setup();
    const tagsPath = `${API.blueprint(BLUEPRINT_ARN)}/tags`;
    const fetchMock = mockApi({
      [API.blueprint(BLUEPRINT_ARN)]: { body: { blueprint: createBlueprint() } },
      [`${API.blueprint(BLUEPRINT_ARN)}/versions`]: { body: { versions: [] } },
      [tagsPath]: { body: { tags: { team: 'lc' } } },
      [`PUT ${tagsPath}`]: { status: 204 },
    });
    renderApp(PAGES.blueprint(BLUEPRINT_ARN));
    await screen.findByText('team');
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage tags' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: /Remove/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', tagsPath)).toEqual([
        { tags: {}, loaded: { team: 'lc' } },
      ]),
    );
  });

  it('should save an edited schema to the stage that was shown', async () => {
    // Arrange
    const user = userEvent.setup();
    const newSchema = '{"class":"Receipt"}';
    const fetchMock = mockApi({
      [API.blueprint(BLUEPRINT_ARN)]: { body: { blueprint: createTwoStageBlueprint() } },
      [`${API.blueprint(BLUEPRINT_ARN)}/versions`]: { body: { versions: [] } },
    });
    renderApp(PAGES.blueprint(BLUEPRINT_ARN));
    await user.click(await screen.findByRole('button', { name: 'Live stage' }));
    await user.click(screen.getByRole('button', { name: 'Edit schema' }));
    fireEvent.change(await screen.findByLabelText('Blueprint schema'), {
      target: { value: newSchema },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Blueprint lc-invoice updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', API.blueprint(BLUEPRINT_ARN))).toEqual([
      { stage: 'LIVE', schema: newSchema, loaded: SCHEMA },
    ]);
    // Back on the stage that was edited, not on the one that was changed last
    expect(await screen.findByLabelText('lc-invoice schema')).toHaveTextContent('Invoice');
  });

  it('should save an edited schema', async () => {
    // Arrange
    const user = userEvent.setup();
    const newSchema = '{"class":"Receipt"}';
    const fetchMock = mockApi({
      [API.blueprint(BLUEPRINT_ARN)]: { body: { blueprint: createBlueprint() } },
      [`${API.blueprint(BLUEPRINT_ARN)}/versions`]: { body: { versions: [] } },
    });
    renderApp(`${PAGES.blueprint(BLUEPRINT_ARN)}/edit`);
    fireEvent.change(await screen.findByLabelText('Blueprint schema'), {
      target: { value: newSchema },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Blueprint lc-invoice updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', API.blueprint(BLUEPRINT_ARN))).toEqual([
      { stage: 'LIVE', schema: newSchema, loaded: SCHEMA },
    ]);
  });

  it('should show the stored schema after a change made elsewhere and save over it', async () => {
    // Arrange
    const user = userEvent.setup();
    const typedSchema = '{"class":"Receipt"}';
    const storedSchema = '{"class":"CreditNote"}';
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: `GET ${API.blueprint(BLUEPRINT_ARN)}`,
        save: `PUT ${API.blueprint(BLUEPRINT_ARN)}`,
        before: { blueprint: createBlueprint() },
        after: {
          blueprint: createBlueprint({ stages: [createBlueprintStage({ schema: storedSchema })] }),
        },
        saved: {
          status: 200,
          body: {
            blueprint: createBlueprint({ stages: [createBlueprintStage({ schema: typedSchema })] }),
          },
        },
      }),
      [`${API.blueprint(BLUEPRINT_ARN)}/versions`]: { body: { versions: [] } },
    });
    renderApp(`${PAGES.blueprint(BLUEPRINT_ARN)}/edit`);
    fireEvent.change(await screen.findByLabelText('Blueprint schema'), {
      target: { value: typedSchema },
    });
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const stored = await screen.findByLabelText('Stored schema', { selector: 'pre' });
    const editor = screen.getByLabelText('Blueprint schema');

    // Act
    const typedAfterRefusal = (editor as HTMLTextAreaElement).value;
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(stored).toHaveTextContent('CreditNote');
    expect(typedAfterRefusal).toBe(typedSchema);
    expect(await screen.findByText('Blueprint lc-invoice updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', API.blueprint(BLUEPRINT_ARN))[1]).toEqual({
      stage: 'LIVE',
      schema: typedSchema,
      loaded: storedSchema,
    });
  });
});
