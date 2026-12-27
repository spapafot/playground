import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../../../test/changed-elsewhere';
import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../../../test/test-utils';
import {
  API,
  createProject,
  createProjectSummary,
  PAGES,
  PROJECT_ARN,
} from '../../build-assess-test-data';
import {
  createIngestionJob,
  createLibrary,
  createLibrarySummary,
  createVocabulary,
  LIBRARY_API,
  LIBRARY_ARN,
  LIBRARY_ID,
  LIBRARY_PAGES,
  OTHER_LIBRARY_ARN,
  OUTPUT_URI,
} from './library-test-data';

const SECOND_PROJECT_ARN = `${PROJECT_ARN}-2`;
const PROJECT_LIBRARY_API = `${API.project(PROJECT_ARN)}/library`;
const RUNNING_JOB = createIngestionJob({ status: 'IN_PROGRESS', completedAt: null });
const NO_BUCKET = 'The bucket lc-results does not exist.';
const NO_BUCKET_RESPONSE = { status: 400, body: errorBody('NoSuchOutputBucket', NO_BUCKET) };

describe('LibrariesPage', () => {
  it('should list the libraries and delete the selected one', async () => {
    // Arrange
    const user = userEvent.setup();
    let isDeleted = false;
    const fetchMock = mockApi({
      [LIBRARY_API.libraries]: () => ({
        body: { libraries: isDeleted ? [] : [createLibrarySummary()] },
      }),
      [`DELETE ${LIBRARY_API.library}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(LIBRARY_PAGES.libraries);
    const link = await screen.findByRole('link', { name: 'lc-clinic' });
    const row = within(screen.getByRole('row', { name: /lc-clinic/ }));
    const cells = [
      row.getByText('Clinic words'),
      row.getByText(LIBRARY_ID),
      row.getByText('Active'),
    ];
    await user.click(screen.getByRole('radio', { name: 'Select lc-clinic' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete library' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete library lc-clinic?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(link).toHaveAttribute('href', LIBRARY_PAGES.library);
    expect(cells).toHaveLength(3);
    expect(document.title).toBe('Data Automation Libraries | Amazon Bedrock | us-east-1');
    expect(await screen.findByText('Library lc-clinic deleted.')).toBeVisible();
    expect(await screen.findByText('No libraries')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', LIBRARY_API.library)).toHaveLength(1);
  });
});

describe('CreateLibraryPage', () => {
  it('should refuse a bad name and a missing key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(`${LIBRARY_PAGES.libraries}/create`);
    await user.type(await screen.findByPlaceholderText('Enter a library name'), 'lc clinic');
    await user.click(screen.getByRole('checkbox', { name: /Customize encryption settings/ }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Create library' }));

    // Assert
    expect(
      screen.getAllByText('Up to 128 letters, numbers, hyphens and underscores.').length,
    ).toBeGreaterThan(1);
    expect(screen.getAllByText('Choose a key or enter its ARN.').length).toBeGreaterThan(1);
    expect(getRequestBodies(fetchMock, 'POST', LIBRARY_API.libraries)).toHaveLength(0);
  });

  it('should show above the buttons why the library was not created, then create it', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'A library with this name already exists.';
    let isRefused = true;
    const fetchMock = mockApi({
      [`POST ${LIBRARY_API.libraries}`]: () =>
        isRefused
          ? { status: 409, body: errorBody('ConflictException', message) }
          : { status: 201, body: { library: createLibrary() } },
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
    });
    renderApp(`${LIBRARY_PAGES.libraries}/create`);
    await user.type(await screen.findByPlaceholderText('Enter a library name'), 'lc-clinic');
    await user.type(screen.getByRole('textbox', { name: /Description/ }), 'Clinic words');
    await user.click(screen.getByRole('button', { name: 'Add new tag' }));
    await user.type(screen.getByPlaceholderText('Enter key'), 'team');
    await user.click(screen.getByRole('button', { name: 'Create library' }));
    const refusal = (await screen.findAllByText(message))[0];

    // Act
    isRefused = false;
    await user.click(screen.getByRole('button', { name: 'Create library' }));

    // Assert
    expect(refusal).toBeDefined();
    expect(await screen.findByText('Library lc-clinic created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LIBRARY_API.libraries)[1]).toEqual({
      name: 'lc-clinic',
      description: 'Clinic words',
      tags: { team: '' },
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-clinic' })).toBeVisible();
  });
});

describe('LibraryDetailsPage', () => {
  it('should show the lists, the projects, the jobs and the tags', async () => {
    // Arrange
    mockApi({
      [LIBRARY_API.library]: {
        body: {
          library: createLibrary({
            ingestionJobs: [
              createIngestionJob({ status: 'FAILED', errorMessage: 'The input is not valid.' }),
            ],
          }),
        },
      },
      [LIBRARY_API.tags]: { body: { tags: { team: 'lc-words' } } },
      [API.projects]: {
        body: {
          projects: [
            createProjectSummary({ libraryArn: LIBRARY_ARN }),
            createProjectSummary({ arn: SECOND_PROJECT_ARN, name: 'lc-other' }),
          ],
        },
      },
    });

    // Act
    renderApp(LIBRARY_PAGES.library);

    // Assert
    const list = within(await screen.findByRole('row', { name: /medical-en/ }));
    expect(list.getByRole('link', { name: 'medical-en' })).toHaveAttribute(
      'href',
      LIBRARY_PAGES.vocabulary,
    );
    expect(list.getByText('English')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'lc-invoices' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'lc-other' })).toBeNull();
    const job = within(screen.getByRole('row', { name: /lc-job/ }));
    expect(job.getByText('Failed')).toBeInTheDocument();
    expect(job.getByText('The input is not valid.')).toBeInTheDocument();
    expect(screen.getByText(/The emulator writes no result files/)).toBeVisible();
    expect(await screen.findByText('lc-words')).toBeVisible();
  });

  it('should start no second job while one runs', async () => {
    // Arrange
    mockApi({
      [LIBRARY_API.library]: {
        body: {
          library: createLibrary({
            ingestionJobs: [createIngestionJob({ status: 'IN_PROGRESS', completedAt: null })],
          }),
        },
      },
    });

    // Act
    renderApp(LIBRARY_PAGES.library);

    // Assert
    const addButton = await screen.findByRole('button', { name: 'Add custom vocabulary list' });
    expect(addButton).toHaveAttribute('aria-disabled', 'true');
  });

  it('should save the description only when it changed', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [`PUT ${LIBRARY_API.library}`]: { body: { library: createLibrary({ description: null }) } },
    });
    renderApp(LIBRARY_PAGES.library);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    const requestsWithoutChange = getRequestBodies(fetchMock, 'PUT', LIBRARY_API.library).length;
    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.clear(await screen.findByRole('textbox', { name: /Description/ }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    // Assert
    expect(requestsWithoutChange).toBe(0);
    expect(await screen.findByText('Library lc-clinic updated.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', LIBRARY_API.library)).toEqual([{ description: '' }]);
  });

  it('should delete a list with a job that writes to the location of the last one', async () => {
    // Arrange
    const user = userEvent.setup();
    const deletePath = `${LIBRARY_API.vocabulary}/delete`;
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [`POST ${deletePath}`]: { body: { job: createIngestionJob({ operation: 'DELETE' }) } },
    });
    renderApp(LIBRARY_PAGES.library);
    await user.click(await screen.findByRole('radio', { name: 'Select medical-en' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete custom vocabulary list' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete custom vocabulary list' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(
      await screen.findByText(
        'Ingestion job started. It deletes the custom vocabulary list medical-en.',
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', deletePath)).toEqual([{ outputUri: OUTPUT_URI }]);
  });
});

describe('associated projects', () => {
  it('should offer only projects without a library and report each one that failed', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The project is being updated.';
    const secondApi = `${API.project(SECOND_PROJECT_ARN)}/library`;
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [API.projects]: {
        body: {
          projects: [
            createProjectSummary(),
            createProjectSummary({ arn: SECOND_PROJECT_ARN, name: 'lc-calls' }),
            createProjectSummary({
              arn: `${PROJECT_ARN}-3`,
              name: 'lc-taken',
              libraryArn: OTHER_LIBRARY_ARN,
            }),
          ],
        },
      },
      [`PUT ${PROJECT_LIBRARY_API}`]: { body: { project: createProject() } },
      [`PUT ${secondApi}`]: { status: 409, body: errorBody('ConflictException', message) },
    });
    renderApp(LIBRARY_PAGES.library);
    await user.click(await screen.findByRole('button', { name: 'Associate projects' }));
    const dialog = await screen.findByRole('dialog', { name: 'Associate projects' });
    await user.click(within(dialog).getByRole('button', { name: /Projects/ }));
    await user.click(await within(dialog).findByRole('option', { name: /lc-invoices/ }));
    await user.click(within(dialog).getByRole('option', { name: /lc-calls/ }));
    const taken = within(dialog).getByRole('option', { name: /lc-taken/ });

    // Act
    const isTakenDisabled = taken.getAttribute('aria-disabled');
    await user.keyboard('{Escape}');
    await user.click(within(dialog).getByRole('button', { name: 'Associate project' }));

    // Assert
    expect(isTakenDisabled).toBe('true');
    await expectErrorInDialog('Associate projects', {
      header: 'Failed to associate 1 project',
      message: `lc-calls: ${message}`,
    });
    expect(await screen.findByText('Library lc-clinic associated with 1 project.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', PROJECT_LIBRARY_API)).toEqual([
      { libraryArn: LIBRARY_ARN, loaded: null },
    ]);
  });

  it('should associate a library from the project and take it out again', async () => {
    // Arrange
    const user = userEvent.setup();
    let libraryArn: string | null = null;
    const fetchMock = mockApi({
      [API.project(PROJECT_ARN)]: () => ({ body: { project: createProject({ libraryArn }) } }),
      [LIBRARY_API.libraries]: { body: { libraries: [createLibrarySummary()] } },
      [`PUT ${PROJECT_LIBRARY_API}`]: () => {
        libraryArn = libraryArn ? null : LIBRARY_ARN;
        return { body: { project: createProject({ libraryArn }) } };
      },
    });
    renderApp(PAGES.project(PROJECT_ARN));
    await user.click(await screen.findByRole('button', { name: 'Associate a library' }));
    const dialog = await screen.findByRole('dialog', { name: 'Associate a library' });
    await user.click(within(dialog).getByRole('button', { name: /Library/ }));
    await user.click(await within(dialog).findByRole('option', { name: /lc-clinic/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Associate library' }));
    const link = await screen.findByRole('link', { name: 'lc-clinic' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Dissociate library' }));
    const confirmation = await screen.findByRole('dialog', { name: 'Dissociate project' });
    await user.click(within(confirmation).getByRole('button', { name: 'Dissociate project' }));

    // Assert
    expect(link).toHaveAttribute('href', LIBRARY_PAGES.library);
    expect(await screen.findByText('No associated library')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', PROJECT_LIBRARY_API)).toEqual([
      { libraryArn: LIBRARY_ARN, loaded: null },
      { libraryArn: null, loaded: LIBRARY_ARN },
    ]);
  });
});

describe('a library that was changed elsewhere', () => {
  const LIBRARIES = {
    [LIBRARY_API.libraries]: {
      body: {
        libraries: [
          createLibrarySummary(),
          createLibrarySummary({ arn: OTHER_LIBRARY_ARN, name: 'lc-other' }),
        ],
      },
    },
  };

  function projectChanges(before: string | null, after: string | null) {
    return changedElsewhere({
      read: `GET ${API.project(PROJECT_ARN)}`,
      save: `PUT ${PROJECT_LIBRARY_API}`,
      before: { project: createProject({ libraryArn: before }) },
      after: { project: createProject({ libraryArn: after }) },
      saved: { body: { project: createProject() } },
    });
  }

  it('should name the library that is stored now, then replace it on purpose', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...LIBRARIES, ...projectChanges(null, OTHER_LIBRARY_ARN) });
    renderApp(PAGES.project(PROJECT_ARN));
    await user.click(await screen.findByRole('button', { name: 'Associate a library' }));
    const dialog = await screen.findByRole('dialog', { name: 'Associate a library' });
    await user.click(within(dialog).getByRole('button', { name: /Library/ }));
    await user.click(await within(dialog).findByRole('option', { name: /lc-clinic/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Associate library' }));

    // Act
    const notice = await within(dialog).findByText(/uses the library lc-other now/);
    const associate = within(dialog).getByRole('button', { name: 'Associate library' });
    await waitFor(() => expect(associate).toBeEnabled());
    await user.click(associate);

    // Assert
    expect(notice).toHaveTextContent('Associating again replaces it.');
    await screen.findByText('Library lc-clinic associated with project lc-invoices.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', PROJECT_LIBRARY_API)).toEqual([
      { libraryArn: LIBRARY_ARN, loaded: null },
      { libraryArn: LIBRARY_ARN, loaded: OTHER_LIBRARY_ARN },
    ]);
  });

  it('should ask again before it takes another library out of the project', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...LIBRARIES,
      ...projectChanges(LIBRARY_ARN, OTHER_LIBRARY_ARN),
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [API.projects]: {
        body: { projects: [createProjectSummary({ libraryArn: LIBRARY_ARN })] },
      },
    });
    renderApp(LIBRARY_PAGES.library);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-invoices' }));
    await user.click(screen.getByRole('button', { name: 'Dissociate project' }));
    const dialog = await screen.findByRole('dialog', { name: 'Dissociate project' });
    await user.click(within(dialog).getByRole('button', { name: 'Dissociate project' }));

    // Act
    const notice = await within(dialog).findByText(/uses the library lc-other now/);
    const question = within(dialog).getByText(/^Take the library/).textContent;
    const dissociate = within(dialog).getByRole('button', { name: 'Dissociate project' });
    const takesDoubleClick = !dissociate.hasAttribute('disabled');
    await waitFor(() => expect(dissociate).toBeEnabled());
    await user.click(dissociate);

    // Assert
    expect(notice).toHaveTextContent('Nothing was saved.');
    expect(takesDoubleClick).toBe(false);
    expect(question).toContain('Take the library lc-other out of the project lc-invoices?');
    await screen.findByText('Library lc-other dissociated from project lc-invoices.');
    expect(getRequestBodies(fetchMock, 'PUT', PROJECT_LIBRARY_API)).toEqual([
      { libraryArn: null, loaded: LIBRARY_ARN },
      { libraryArn: null, loaded: OTHER_LIBRARY_ARN },
    ]);
  });

  it('should save nothing more when the library was taken out elsewhere', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...LIBRARIES, ...projectChanges(LIBRARY_ARN, null) });
    renderApp(PAGES.project(PROJECT_ARN));
    await user.click(await screen.findByRole('button', { name: 'Dissociate library' }));
    const dialog = await screen.findByRole('dialog', { name: 'Dissociate project' });
    await user.click(within(dialog).getByRole('button', { name: 'Dissociate project' }));

    // Act
    const notice = await within(dialog).findByText(/uses no library now/);
    const close = within(dialog).getByRole('button', { name: 'Close' });
    await waitFor(() => expect(close).toBeEnabled());
    await user.click(close);

    // Assert
    expect(notice).toHaveTextContent('The project used the library lc-clinic');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', PROJECT_LIBRARY_API)).toHaveLength(1);
  });

  it('should take a project out of the choice that got another library meanwhile', async () => {
    // Arrange
    const user = userEvent.setup();
    let isTaken = false;
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [API.projects]: () => ({
        body: {
          projects: [createProjectSummary({ libraryArn: isTaken ? OTHER_LIBRARY_ARN : null })],
        },
      }),
      [`PUT ${PROJECT_LIBRARY_API}`]: () => {
        isTaken = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'The library changed.') };
      },
    });
    renderApp(LIBRARY_PAGES.library);
    await user.click(await screen.findByRole('button', { name: 'Associate projects' }));
    const dialog = await screen.findByRole('dialog', { name: 'Associate projects' });
    await user.click(within(dialog).getByRole('button', { name: /Projects/ }));
    await user.click(await within(dialog).findByRole('option', { name: /lc-invoices/ }));
    await user.keyboard('{Escape}');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Associate project' }));
    const reason = await within(dialog).findByText(
      'lc-invoices uses another library now and is no longer chosen. Dissociate that one first.',
    );
    await user.click(within(dialog).getByRole('button', { name: 'Associate project' }));

    // Assert
    expect(reason).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Remove lc-invoices' })).toBeNull();
    expect(within(dialog).queryByText('The library changed.')).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', PROJECT_LIBRARY_API)).toHaveLength(1);
  });
});

describe('AddVocabularyPage', () => {
  it('should name each field that is missing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary({ ingestionJobs: [] }) } },
    });
    renderApp(LIBRARY_PAGES.addVocabulary);
    await screen.findByRole('textbox', { name: 'Phrase 1' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Add custom vocabulary list' }));

    // Assert
    expect(screen.getByText('Enter an entity ID.')).toBeInTheDocument();
    expect(screen.getAllByText('Choose a language.')).not.toHaveLength(0);
    expect(screen.getByText('Enter a word or a phrase.')).toBeInTheDocument();
    expect(screen.getByText('Enter an S3 URI such as s3://bucket/prefix/.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', LIBRARY_API.vocabularies)).toHaveLength(0);
  });

  it('should keep what was typed when the ID is taken, then add the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'This library already has a custom vocabulary list with the ID medical-en.';
    let isTaken = true;
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [`POST ${LIBRARY_API.vocabularies}`]: () =>
        isTaken
          ? { status: 409, body: errorBody('ConflictException', message) }
          : { status: 201, body: { job: createIngestionJob() } },
    });
    renderApp(LIBRARY_PAGES.addVocabulary);
    await user.type(await screen.findByPlaceholderText('medical-en'), 'medical-en');
    await user.click(screen.getByRole('button', { name: /Language/ }));
    await user.click(await screen.findByRole('option', { name: 'German' }));
    await user.type(screen.getByRole('textbox', { name: 'Phrase 1' }), 'ibuprofen');
    await user.click(screen.getByRole('button', { name: 'Add phrase' }));
    await user.type(screen.getByRole('textbox', { name: 'Phrase 2' }), 'sheesha');
    await user.type(screen.getByRole('textbox', { name: 'Display phrase 2 as' }), 'Shisha');
    await user.click(screen.getByRole('button', { name: 'Add custom vocabulary list' }));
    await screen.findAllByText(message);

    // Act
    isTaken = false;
    await user.type(screen.getByPlaceholderText('medical-en'), '-2');
    await user.click(screen.getByRole('button', { name: 'Add custom vocabulary list' }));

    // Assert
    expect(
      await screen.findByText(
        'Ingestion job started. It adds the custom vocabulary list medical-en-2.',
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LIBRARY_API.vocabularies)[1]).toEqual({
      id: 'medical-en-2',
      language: 'DE',
      phrases: [{ text: 'ibuprofen' }, { text: 'sheesha', displayAsText: 'Shisha' }],
      outputUri: OUTPUT_URI,
    });
  });
});

describe('a job location in a bucket that does not exist', () => {
  it('should say so at the field until the location changes', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [LIBRARY_API.vocabulary]: { body: { vocabulary: createVocabulary() } },
      [`PUT ${LIBRARY_API.vocabulary}`]: NO_BUCKET_RESPONSE,
    });
    renderApp(LIBRARY_PAGES.vocabulary);
    await user.click(await screen.findByRole('button', { name: 'Remove sheesha' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Save updates' }));
    const location = screen.getByRole('textbox', { name: 'S3 location of the job result' });
    await screen.findByText(NO_BUCKET);
    const description = location.getAttribute('aria-describedby')?.split(' ') ?? [];
    const describedBy = description.map((id) => document.getElementById(id)?.textContent);
    await user.type(location, 'new/');

    // Assert
    expect(describedBy.join(' ')).toContain(NO_BUCKET);
    expect(screen.queryByText(NO_BUCKET)).not.toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', LIBRARY_API.vocabulary)).toHaveLength(1);
  });

  it('should say so once in the dialog that deletes a list', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [`POST ${LIBRARY_API.vocabulary}/delete`]: NO_BUCKET_RESPONSE,
    });
    renderApp(LIBRARY_PAGES.library);
    await user.click(await screen.findByRole('radio', { name: 'Select medical-en' }));
    await user.click(screen.getByRole('button', { name: 'Delete custom vocabulary list' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete custom vocabulary list' });

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await within(dialog).findAllByText(NO_BUCKET)).toHaveLength(1);
    expect(screen.queryByText('Failed to delete custom vocabulary list')).toBeNull();
  });
});

describe('EditVocabularyPage', () => {
  const STORED = {
    description: 'Medication terms',
    language: 'EN',
    phrases: createVocabulary().phrases,
  };

  function mockEndingJob() {
    let hasEnded = false;
    const phrases = [{ text: 'naproxen', displayAsText: null }];
    mockApi({
      [LIBRARY_API.library]: () => ({
        body: {
          library: createLibrary({
            ingestionJobs: [hasEnded ? createIngestionJob() : RUNNING_JOB],
          }),
        },
      }),
      [LIBRARY_API.vocabulary]: () => ({
        body: { vocabulary: createVocabulary(hasEnded ? { phrases } : {}) },
      }),
    });
    return () => {
      hasEnded = true;
    };
  }

  it('should wait for a running job, then show the list that it made', async () => {
    // Arrange
    const endJob = mockEndingJob();
    renderApp(LIBRARY_PAGES.vocabulary);
    const notice = await screen.findByText('An ingestion job of this library is running');
    const wasDisabled = screen
      .getByRole('button', { name: 'Save updates' })
      .hasAttribute('disabled');

    // Act
    endJob();

    // Assert
    expect(await screen.findByDisplayValue('naproxen', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(wasDisabled).toBe(true);
    expect(notice).not.toBeInTheDocument();
    expect(screen.queryByDisplayValue('ibuprofen')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save updates' })).toBeEnabled();
  });

  it('should keep what the user typed when the job ends', async () => {
    // Arrange
    const user = userEvent.setup();
    const endJob = mockEndingJob();
    renderApp(LIBRARY_PAGES.vocabulary);
    await user.type(await screen.findByRole('textbox', { name: 'Phrase 1' }), ' forte');

    // Act
    endJob();

    // Assert
    await waitFor(
      () => expect(screen.getByRole('button', { name: 'Save updates' })).toBeEnabled(),
      { timeout: 4000 },
    );
    expect(screen.getByDisplayValue('ibuprofen forte')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('naproxen')).not.toBeInTheDocument();
  });

  it('should start no job without a change', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [LIBRARY_API.vocabulary]: { body: { vocabulary: createVocabulary() } },
    });
    renderApp(LIBRARY_PAGES.vocabulary);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Save updates' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-clinic' })).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', LIBRARY_API.vocabulary)).toHaveLength(0);
  });

  it('should name everything that is stored after a change made elsewhere, then replace it', async () => {
    // Arrange
    const user = userEvent.setup();
    const changed = createVocabulary({
      description: 'Changed elsewhere',
      language: 'DE',
      phrases: [{ text: 'naproxen', displayAsText: 'Naproxen' }],
    });
    let saveCount = 0;
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [LIBRARY_API.vocabulary]: () => ({
        body: { vocabulary: saveCount === 0 ? createVocabulary() : changed },
      }),
      [`PUT ${LIBRARY_API.vocabulary}`]: () => {
        saveCount += 1;
        return saveCount === 1
          ? { status: 409, body: errorBody('ChangedSinceOpened', 'The list changed.') }
          : { body: { job: createIngestionJob() } };
      },
    });
    renderApp(LIBRARY_PAGES.vocabulary);
    await user.click(await screen.findByRole('button', { name: 'Remove sheesha' }));
    await user.click(screen.getByRole('button', { name: 'Save updates' }));
    await screen.findByText('The custom vocabulary list changed since you opened this page');

    // Act
    const storedTexts = [
      screen.getByText('Description: Changed elsewhere'),
      screen.getByText('Language: German'),
      screen.getByText('Phrases: naproxen (shown as "Naproxen")'),
    ];
    await user.click(screen.getByRole('button', { name: 'Save updates' }));

    // Assert
    expect(storedTexts).toHaveLength(3);
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', LIBRARY_API.vocabulary)).toHaveLength(2),
    );
    const input = {
      description: 'Medication terms',
      language: 'EN',
      phrases: [{ text: 'ibuprofen' }],
      outputUri: OUTPUT_URI,
    };
    expect(getRequestBodies(fetchMock, 'PUT', LIBRARY_API.vocabulary)).toEqual([
      { ...input, loaded: STORED },
      {
        ...input,
        loaded: {
          description: 'Changed elsewhere',
          language: 'DE',
          phrases: [{ text: 'naproxen', displayAsText: 'Naproxen' }],
        },
      },
    ]);
  });

  it('should say so when the list was deleted elsewhere', async () => {
    // Arrange
    mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [LIBRARY_API.vocabulary]: { status: 404, body: errorBody('NotFound', 'Not found.') },
    });

    // Act
    renderApp(LIBRARY_PAGES.vocabulary);

    // Assert
    expect(await screen.findByText('Custom vocabulary list not found')).toBeVisible();
  });
});
