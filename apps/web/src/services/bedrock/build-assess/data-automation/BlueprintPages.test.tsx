import { fireEvent, screen, within } from '@testing-library/react';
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
  createBlueprintSummary,
  createBlueprintVersion,
  createProjectSummary,
  PAGES,
  PHOTO_BLUEPRINT_ARN,
  PROJECT_ARN,
  SCHEMA,
} from '../build-assess-test-data';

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
    expect(getRequestBodies(fetchMock, 'POST', versionsPath)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'DELETE', `${versionsPath}/2`)).toHaveLength(1);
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
      { schema: newSchema, loaded: SCHEMA },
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
        after: { blueprint: createBlueprint({ schema: storedSchema }) },
        saved: { status: 200, body: { blueprint: createBlueprint({ schema: typedSchema }) } },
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
      schema: typedSchema,
      loaded: storedSchema,
    });
  });
});
