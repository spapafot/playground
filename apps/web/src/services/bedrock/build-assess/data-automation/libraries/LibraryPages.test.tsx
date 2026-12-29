import { screen, waitFor, within } from '@testing-library/react';
import userEvent, { type UserEvent } from '@testing-library/user-event';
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
  LIBRARY_PAGES,
  OTHER_LIBRARY_ARN,
  OUTPUT_URI,
} from './library-test-data';

const SECOND_PROJECT_ARN = `${PROJECT_ARN}-2`;
const PROJECT_LIBRARY_API = `${API.project(PROJECT_ARN)}/library`;
const RUNNING_JOB = createIngestionJob({ status: 'IN_PROGRESS', completedAt: null });
const NO_BUCKET = 'The bucket lc-results does not exist.';
const NO_BUCKET_RESPONSE = { status: 400, body: errorBody('NoSuchLocationBucket', NO_BUCKET) };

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
      row.getByText('Custom vocabulary'),
      row.getByText('Active'),
    ];
    await user.click(screen.getByRole('radio', { name: 'Select lc-clinic' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete library' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete "lc-clinic" library' });
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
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

describe('CreateLibraryModal', () => {
  const EMPTY_LIST = { [LIBRARY_API.libraries]: { body: { libraries: [] } } };

  async function openDialog(user: UserEvent) {
    renderApp(LIBRARY_PAGES.libraries);
    await screen.findByText('No libraries');
    await user.click(screen.getAllByRole('button', { name: 'Create library' })[0]!);
    return within(await screen.findByRole('dialog', { name: 'Create library' }));
  }

  it('should refuse a bad name and a missing key', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi(EMPTY_LIST);
    const dialog = await openDialog(user);
    const keySection = dialog.getByRole('button', { name: /^KMS key for library editing/ });
    await user.type(dialog.getByPlaceholderText('Enter a library name'), 'lc clinic');
    await user.click(keySection);
    await user.click(dialog.getByRole('checkbox', { name: /Customize encryption settings/ }));
    await user.click(keySection);

    // Act
    await user.click(dialog.getByRole('button', { name: 'Create library' }));

    // Assert
    expect(
      screen.getByText('Up to 128 letters, numbers, hyphens and underscores.'),
    ).toBeInTheDocument();
    expect(keySection).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByText('Choose a key or enter its ARN.').length).toBeGreaterThan(1);
    expect(getRequestBodies(fetchMock, 'POST', LIBRARY_API.libraries)).toHaveLength(0);
  });

  it('should say in the dialog why the library was not created, then create it', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'A library with this name already exists.';
    let isRefused = true;
    const fetchMock = mockApi({
      ...EMPTY_LIST,
      [`POST ${LIBRARY_API.libraries}`]: () =>
        isRefused
          ? { status: 409, body: errorBody('ConflictException', message) }
          : { status: 201, body: { library: createLibrary() } },
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
    });
    const dialog = await openDialog(user);
    await user.type(dialog.getByPlaceholderText('Enter a library name'), 'lc-clinic');
    await user.type(dialog.getByRole('textbox', { name: /Description/ }), 'Clinic words');
    await user.click(dialog.getByRole('button', { name: /^Tags for library editing/ }));
    await user.click(dialog.getByRole('button', { name: 'Add new tag' }));
    await user.type(dialog.getByPlaceholderText('Enter key'), 'team');
    await user.click(dialog.getByRole('button', { name: 'Create library' }));
    await expectErrorInDialog('Create library', { header: 'Failed to create library', message });
    const create = dialog.getByRole('button', { name: 'Create library' });
    await waitFor(() => expect(create).toBeEnabled());

    // Act
    isRefused = false;
    await user.click(create);

    // Assert
    expect(await screen.findByText('Library lc-clinic created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'POST', LIBRARY_API.libraries)[1]).toEqual({
      name: 'lc-clinic',
      description: 'Clinic words',
      tags: { team: '' },
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-clinic' })).toBeVisible();
  });
});

/** The section is closed at first, and has its buttons only while it is open. */
async function openProjects(user: UserEvent): Promise<void> {
  await user.click(await screen.findByRole('button', { name: /^Associated projects/ }));
}

describe('LibraryDetailsPage', () => {
  it('should show the lists, the projects, the jobs and the tags', async () => {
    // Arrange
    const user = userEvent.setup();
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
    await openProjects(user);
    expect(await screen.findByRole('link', { name: 'lc-invoices' })).toBeVisible();
    expect(screen.queryByRole('link', { name: 'lc-other' })).toBeNull();
    await user.click(screen.getByRole('tab', { name: 'Ingestion jobs' }));
    const job = within(screen.getByRole('row', { name: /lc-job/ }));
    expect(job.getByText('Failed')).toBeInTheDocument();
    expect(job.getByText('The input is not valid.')).toBeInTheDocument();
    expect(screen.getByText(/The emulator writes no result files/)).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Tags' }));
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
        'Custom vocabulary update in progress. An ingestion job deletes the list medical-en.',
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
    await openProjects(user);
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
    await openProjects(user);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-invoices' }));
    await user.click(screen.getByRole('button', { name: 'Dissociate project' }));
    const dialog = await screen.findByRole('dialog', { name: 'Dissociate project' });
    // The second half of the double click must not save over what nobody has read
    await user.dblClick(within(dialog).getByRole('button', { name: 'Dissociate project' }));

    // Act
    const notice = await within(dialog).findByText(/uses the library lc-other now/);
    const question = within(dialog).getByText(/^Take the library/).textContent;
    const dissociate = within(dialog).getByRole('button', { name: 'Dissociate project' });
    await waitFor(() => expect(dissociate).toBeEnabled());
    await user.click(dissociate);

    // Assert
    expect(notice).toHaveTextContent('Nothing was saved.');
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
    await openProjects(user);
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
    expect(screen.getByText('Enter a list name.')).toBeInTheDocument();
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
    await user.type(await screen.findByPlaceholderText('my_vocabulary_list'), 'medical-en');
    await user.click(screen.getByRole('button', { name: /Language/ }));
    await user.click(await screen.findByRole('option', { name: 'German' }));
    await user.type(screen.getByRole('textbox', { name: 'Phrase 1' }), 'ibuprofen');
    await user.click(screen.getByRole('button', { name: 'Add new phrase' }));
    await user.type(screen.getByRole('textbox', { name: 'Phrase 2' }), 'sheesha');
    await user.type(screen.getByRole('textbox', { name: 'Display phrase 2 as' }), 'Shisha');
    await user.click(screen.getByRole('button', { name: 'Add custom vocabulary list' }));
    await screen.findAllByText(message);

    // Act
    isTaken = false;
    await user.type(screen.getByPlaceholderText('my_vocabulary_list'), '-2');
    await user.click(screen.getByRole('button', { name: 'Add custom vocabulary list' }));

    // Assert
    expect(
      await screen.findByText(
        'Custom vocabulary update in progress. An ingestion job adds the list medical-en-2.',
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

async function deletePhrase(user: UserEvent, phrase: string): Promise<void> {
  await user.click(await screen.findByRole('checkbox', { name: `Select ${phrase}` }));
  await user.click(screen.getByRole('button', { name: 'Delete phrases' }));
}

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
    await deletePhrase(user, 'sheesha');

    // Act
    await user.click(screen.getByRole('button', { name: 'Save updates' }));
    await screen.findByText(NO_BUCKET);
    const location = screen.getByRole('textbox', { name: 'S3 URI' });
    const description = location.getAttribute('aria-describedby')?.split(' ') ?? [];
    const describedBy = description.map((id) => document.getElementById(id)?.textContent);
    await user.type(location, 'new/');

    // Assert
    expect(describedBy.join(' ')).toContain(NO_BUCKET);
    expect(screen.queryByText(NO_BUCKET)).not.toBeInTheDocument();
    // The tests run without the styles that hide a closed section
    expect(screen.getByRole('button', { name: /^Custom S3 bucket/ })).toHaveAttribute(
      'aria-expanded',
      'true',
    );
    expect(location).toHaveValue(`${OUTPUT_URI}new/`);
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

    // Act
    endJob();

    // Assert
    expect(
      await screen.findByRole('rowheader', { name: 'naproxen' }, { timeout: 4000 }),
    ).toBeInTheDocument();
    expect(notice).not.toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'ibuprofen' })).not.toBeInTheDocument();
  });

  it('should keep the changes of the user when the job ends', async () => {
    // Arrange
    const user = userEvent.setup();
    const endJob = mockEndingJob();
    renderApp(LIBRARY_PAGES.vocabulary);
    await deletePhrase(user, 'sheesha');
    const wasDisabled = screen
      .getByRole('button', { name: 'Save updates' })
      .hasAttribute('disabled');

    // Act
    endJob();

    // Assert
    await waitFor(
      () => expect(screen.getByRole('button', { name: 'Save updates' })).toBeEnabled(),
      { timeout: 4000 },
    );
    expect(wasDisabled).toBe(true);
    expect(screen.getByRole('rowheader', { name: 'ibuprofen' })).toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'sheesha' })).not.toBeInTheDocument();
    expect(screen.queryByRole('rowheader', { name: 'naproxen' })).not.toBeInTheDocument();
  });

  it('should sum up the changes, and offer no save without one', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [LIBRARY_API.vocabulary]: { body: { vocabulary: createVocabulary() } },
      [`PUT ${LIBRARY_API.vocabulary}`]: { body: { job: createIngestionJob() } },
    });
    renderApp(LIBRARY_PAGES.vocabulary);
    const noUpdates = await screen.findByText('No updates.');
    const save = screen.getByRole('button', { name: 'Save updates' });
    const wasDisabled = save.hasAttribute('disabled');

    // Act
    await deletePhrase(user, 'sheesha');
    await user.click(screen.getByRole('button', { name: 'Add phrases' }));
    const dialog = within(await screen.findByRole('dialog', { name: 'Add phrases' }));
    await user.type(dialog.getByRole('textbox', { name: 'Phrase 1' }), 'naproxen');
    await user.type(dialog.getByRole('textbox', { name: 'Display phrase 1 as' }), 'Naproxen');
    await user.click(dialog.getByRole('button', { name: 'Add phrases' }));
    const updates = within(screen.getByRole('list', { name: 'Summary of updates' }))
      .getAllByRole('listitem')
      .map(({ textContent }) => textContent);
    await user.click(save);

    // Assert
    expect(wasDisabled).toBe(true);
    expect(noUpdates).not.toBeInTheDocument();
    expect(updates).toEqual([
      'Phrases to add (1): naproxen (shown as "Naproxen")',
      'Phrases to delete (1): sheesha (shown as "Shisha")',
    ]);
    expect(
      await screen.findByText(
        'Custom vocabulary update in progress. An ingestion job updates the list medical-en.',
      ),
    ).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', LIBRARY_API.vocabulary)).toEqual([
      {
        description: 'Medication terms',
        language: 'EN',
        phrases: [{ text: 'ibuprofen' }, { text: 'naproxen', displayAsText: 'Naproxen' }],
        outputUri: OUTPUT_URI,
        loaded: STORED,
      },
    ]);
  });

  it('should filter the phrases with Enter and "Clear filter" without saving the list', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [LIBRARY_API.vocabulary]: { body: { vocabulary: createVocabulary() } },
      [`PUT ${LIBRARY_API.vocabulary}`]: { body: { job: createIngestionJob() } },
    });
    renderApp(LIBRARY_PAGES.vocabulary);
    await deletePhrase(user, 'sheesha');

    // Act
    await user.type(screen.getByRole('searchbox', { name: 'Find phrases' }), 'xyz{Enter}');
    const clearFilter = await screen.findByRole('button', { name: 'Clear filter' });
    const isFilteredOut = screen.queryByRole('rowheader', { name: 'ibuprofen' }) === null;
    await user.click(clearFilter);
    await user.type(screen.getByRole('checkbox', { name: 'Select ibuprofen' }), '{Enter}');

    // Assert
    expect(isFilteredOut).toBe(true);
    expect(screen.getByRole('rowheader', { name: 'ibuprofen' })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', LIBRARY_API.vocabulary)).toHaveLength(0);
  });

  it('should save after one of two identical phrases was deleted', async () => {
    // Arrange
    const user = userEvent.setup();
    const phrase = { text: 'ibuprofen', displayAsText: null };
    const fetchMock = mockApi({
      [LIBRARY_API.library]: { body: { library: createLibrary() } },
      [LIBRARY_API.vocabulary]: {
        body: { vocabulary: createVocabulary({ phrases: [phrase, phrase] }) },
      },
      [`PUT ${LIBRARY_API.vocabulary}`]: { body: { job: createIngestionJob() } },
    });
    renderApp(LIBRARY_PAGES.vocabulary);
    const [first] = await screen.findAllByRole('checkbox', { name: 'Select ibuprofen' });

    // Act
    await user.click(first as HTMLElement);
    await user.click(screen.getByRole('button', { name: 'Delete phrases' }));
    await user.click(screen.getByRole('button', { name: 'Save updates' }));

    // Assert
    await waitFor(() =>
      expect(getRequestBodies(fetchMock, 'PUT', LIBRARY_API.vocabulary)).toMatchObject([
        { phrases: [{ text: 'ibuprofen' }] },
      ]),
    );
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
    await deletePhrase(user, 'sheesha');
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
