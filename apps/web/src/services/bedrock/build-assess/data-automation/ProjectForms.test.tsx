import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { changedElsewhere } from '../../../../test/changed-elsewhere';
import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { defaultStandardOutput } from '../build-assess-format';
import {
  API,
  BLUEPRINT_ARN,
  createBlueprintSummary,
  createProject,
  PAGES,
  PHOTO_BLUEPRINT_ARN,
  PROJECT_ARN,
} from '../build-assess-test-data';
import type { StandardOutputSettings } from '../build-assess-types';

const BLUEPRINTS = [
  createBlueprintSummary(),
  createBlueprintSummary({ arn: PHOTO_BLUEPRINT_ARN, name: 'lc-photo', type: 'IMAGE' }),
];

describe('CreateProjectPage', () => {
  it('should refuse a bad name and a document without granularity', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ [API.blueprints]: { body: { blueprints: BLUEPRINTS } } });
    renderApp(`${PAGES.projects}/create`);
    await user.type(await screen.findByPlaceholderText('Enter a project name'), 'lc invoices');
    await user.click(screen.getByRole('checkbox', { name: /^Page/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Element/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create project' }));

    // Assert
    expect(
      screen.getAllByText('Up to 128 letters, numbers, hyphens and underscores.').length,
    ).toBeGreaterThan(1);
    expect(screen.getByText('Choose at least one granularity.')).toBeInTheDocument();
    expect(screen.getByText('Fix the errors in the Document tab.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', API.projects)).toHaveLength(0);
  });

  it('should send the standard output of each file type and the chosen blueprints', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API.blueprints]: { body: { blueprints: BLUEPRINTS } },
      [`POST ${API.projects}`]: {
        status: 201,
        body: { project: createProject({ status: 'IN_PROGRESS' }) },
      },
      [API.project(PROJECT_ARN)]: { body: { project: createProject() } },
    });
    renderApp(`${PAGES.projects}/create?blueprints=${encodeURIComponent(BLUEPRINT_ARN)}`);
    await user.type(await screen.findByPlaceholderText('Enter a project name'), 'lc-invoices');
    await user.type(screen.getByRole('textbox', { name: /Project description/ }), 'Invoices');
    await user.click(screen.getByRole('checkbox', { name: /^Plain text/ }));
    await user.click(screen.getByRole('tab', { name: 'Audio' }));
    await user.click(screen.getByRole('checkbox', { name: /^Speaker labeling/ }));
    await user.click(screen.getByRole('checkbox', { name: /^Audio summary/ }));
    await user.click(screen.getByRole('button', { name: /Blueprints/ }));
    await user.click(await screen.findByRole('option', { name: /lc-photo/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create project' }));

    // Assert
    expect(await screen.findByText('Project lc-invoices created.')).toBeVisible();
    const defaults = defaultStandardOutput();
    expect(getRequestBodies(fetchMock, 'POST', API.projects)).toEqual([
      {
        name: 'lc-invoices',
        description: 'Invoices',
        standardOutput: {
          ...defaults,
          document: { ...defaults.document, textFormats: ['PLAIN_TEXT', 'MARKDOWN'] },
          audio: { ...defaults.audio, speakerLabeling: true, generativeFields: ['AUDIO_SUMMARY'] },
        },
        blueprintArns: [BLUEPRINT_ARN, PHOTO_BLUEPRINT_ARN],
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-invoices' })).toBeVisible();
  });
});

describe('ProjectDetailsPage', () => {
  it('should show the details, what each file type extracts and the blueprints by name', async () => {
    // Arrange
    mockApi({
      [API.project(PROJECT_ARN)]: { body: { project: createProject() } },
      [API.blueprints]: { body: { blueprints: BLUEPRINTS } },
    });

    // Act
    renderApp(PAGES.project(PROJECT_ARN));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-invoices' })).toBeVisible();
    expect(screen.getByText('Completed')).toBeInTheDocument();
    expect(screen.getByText('Live')).toBeInTheDocument();
    expect(screen.getByText('Async')).toBeInTheDocument();
    expect(screen.getByText('Granularity: Page')).toBeInTheDocument();
    expect(screen.getByText('Output format: Markdown')).toBeInTheDocument();
    expect(screen.getByText('Chapter summary')).toBeInTheDocument();
    const link = await screen.findByRole('link', { name: 'lc-invoice' });
    expect(link).toHaveAttribute('href', PAGES.blueprint(BLUEPRINT_ARN));
    expect(screen.getByRole('link', { name: 'lc-invoices' })).toBeInTheDocument();
  });

  it('should show not found for a project the emulator does not know', async () => {
    // Arrange
    mockApi({
      [API.project(PROJECT_ARN)]: {
        status: 404,
        body: { error: { code: 'ResourceNotFoundException', message: 'Project Arn not found.' } },
      },
    });

    // Act
    renderApp(PAGES.project(PROJECT_ARN));

    // Assert
    expect(await screen.findByText('Project not found')).toBeVisible();
  });
});

describe('EditProjectPage', () => {
  it('should keep the name read-only and save the new description and blueprints', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [API.project(PROJECT_ARN)]: (request) =>
        request.method === 'PATCH'
          ? { body: { project: createProject({ description: 'Receipts' }) } }
          : { body: { project: createProject() } },
      [API.blueprints]: { body: { blueprints: BLUEPRINTS } },
    });
    renderApp(`${PAGES.project(PROJECT_ARN)}/edit`);
    const name = await screen.findByPlaceholderText('Enter a project name');
    expect(name).toHaveAttribute('readonly');
    const description = screen.getByRole('textbox', { name: /Project description/ });
    await user.clear(description);
    await user.type(description, 'Receipts');
    await user.click(await screen.findByRole('button', { name: 'Remove lc-invoice' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Project lc-invoices updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', API.project(PROJECT_ARN))).toEqual([
      {
        description: 'Receipts',
        blueprintArns: [],
        loaded: { standardOutput: defaultStandardOutput(), blueprintArns: [BLUEPRINT_ARN] },
      },
    ]);
  });

  it('should save on the second try when no granularity would have been left', async () => {
    // Arrange
    const user = userEvent.setup();
    const output = defaultStandardOutput();
    const withGranularity = (granularity: StandardOutputSettings['document']['granularity']) => ({
      ...output,
      document: { ...output.document, granularity },
    });
    const elsewhere = {
      ...withGranularity(['DOCUMENT']),
      image: { ...output.image, boundingBox: true },
    };
    const fetchMock = mockApi({
      ...changedElsewhere({
        read: `GET ${API.project(PROJECT_ARN)}`,
        save: `PATCH ${API.project(PROJECT_ARN)}`,
        before: {
          project: createProject({ standardOutput: withGranularity(['DOCUMENT', 'PAGE']) }),
        },
        after: { project: createProject({ standardOutput: elsewhere }) },
        saved: { body: { project: createProject() } },
      }),
      [API.blueprints]: { body: { blueprints: BLUEPRINTS } },
    });
    renderApp(`${PAGES.project(PROJECT_ARN)}/edit`);
    await user.click(await screen.findByRole('checkbox', { name: /^Document/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      await screen.findByText(/^Granularity: Document, Output format: Markdown$/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert: the other settings still go with the state that the form was opened with
    expect(await screen.findByText('Project lc-invoices updated.')).toBeVisible();
    const [, second] = getRequestBodies(fetchMock, 'PATCH', API.project(PROJECT_ARN));
    expect(second).toMatchObject({
      standardOutput: withGranularity(['PAGE']),
      loaded: { standardOutput: withGranularity(['DOCUMENT']) },
    });
  });

  it('should list a blueprint once that the project holds in two versions', async () => {
    // Arrange
    const user = userEvent.setup();
    const logError = vi.spyOn(console, 'error');
    const [blueprint] = createProject().blueprints;
    const project = createProject({ blueprints: [{ ...blueprint!, version: '1' }, blueprint!] });
    const fetchMock = mockApi({
      [API.project(PROJECT_ARN)]: { body: { project } },
      [API.blueprints]: { body: { blueprints: BLUEPRINTS } },
    });
    renderApp(`${PAGES.project(PROJECT_ARN)}/edit`);
    expect(await screen.findAllByRole('button', { name: 'Remove lc-invoice' })).toHaveLength(1);

    // Act
    await user.click(screen.getByRole('button', { name: /^Blueprints/ }));
    await user.click(await screen.findByRole('option', { name: /lc-photo/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Project lc-invoices updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', API.project(PROJECT_ARN))).toMatchObject([
      {
        blueprintArns: [BLUEPRINT_ARN, PHOTO_BLUEPRINT_ARN],
        loaded: { blueprintArns: [BLUEPRINT_ARN] },
      },
    ]);
    expect(await screen.findByRole('cell', { name: '1' })).toBeInTheDocument();
    expect(logError).not.toHaveBeenCalled();
  });

  it('should save a description of a project without document output', async () => {
    // Arrange
    const user = userEvent.setup();
    const standardOutput = defaultStandardOutput();
    const project = createProject({
      standardOutput: {
        ...standardOutput,
        document: { ...standardOutput.document, granularity: [], textFormats: [] },
      },
    });
    const fetchMock = mockApi({
      [API.project(PROJECT_ARN)]: { body: { project } },
      [API.blueprints]: { body: { blueprints: BLUEPRINTS } },
    });
    renderApp(`${PAGES.project(PROJECT_ARN)}/edit`);
    const description = await screen.findByRole('textbox', { name: /Project description/ });
    await user.clear(description);

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('Project lc-invoices updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PATCH', API.project(PROJECT_ARN))).toEqual([
      {
        description: '',
        loaded: { standardOutput: project.standardOutput, blueprintArns: [BLUEPRINT_ARN] },
      },
    ]);
  });

  it('should show a refused save above the buttons and keep the typed values', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`GET ${API.project(PROJECT_ARN)}`]: { body: { project: createProject() } },
      [`PATCH ${API.project(PROJECT_ARN)}`]: {
        status: 409,
        body: errorBody('ConflictException', 'The project is being updated.'),
      },
      [API.blueprints]: { body: { blueprints: BLUEPRINTS } },
    });
    renderApp(`${PAGES.project(PROJECT_ARN)}/edit`);
    const description = await screen.findByRole('textbox', { name: /Project description/ });
    await user.clear(description);
    await user.type(description, 'Receipts');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(await screen.findByText('The project is being updated.')).toBeInTheDocument();
    expect(description).toHaveValue('Receipts');
  });
});
