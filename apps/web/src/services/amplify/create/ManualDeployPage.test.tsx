import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { Mock } from 'vitest';
import { afterEach, describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { makeApp, makeBranch, makeJob } from '../deployments/test-fixtures';
import { dismissAmplifyToast, resetNavbarState } from '../ui';

const PAGE_PATH = '/amplify/create/manual-deploy/configure';
const CREATE_PATH = '/api/amplify/create/manual';
const ZIP_PATH = '/api/amplify/apps/d1abc/branches/staging/deployments';
const SOURCE_PATH = '/api/amplify/apps/d1abc/branches/staging/deployments/source';

function createdApp() {
  return { status: 201, body: { app: makeApp(), branch: makeBranch() } };
}

function overviewRoutes() {
  return {
    '/api/amplify/apps/d1abc': { body: { app: makeApp() } },
    '/api/amplify/apps/d1abc/branches': { body: { branches: [makeBranch()] } },
    '/api/amplify/apps/d1abc/branches/staging/jobs': { body: { jobs: [makeJob()] } },
    '/api/amplify/apps/d1abc/domains': { body: { domains: [] } },
  };
}

function zipFile(name = 'site.zip'): File {
  return new File(['PK zip bytes'], name, { type: 'application/zip' });
}

function rawRequestInit(fetchMock: Mock, path: string): RequestInit | undefined {
  const call = fetchMock.mock.calls.find(
    ([input, init]) => String(input) === path && (init as RequestInit)?.method === 'POST',
  );
  return call?.[1] as RequestInit | undefined;
}

async function openPage() {
  renderApp(PAGE_PATH);
  return screen.findByRole('heading', { name: 'Start a manual deployment' });
}

describe('ManualDeployPage', () => {
  afterEach(() => {
    resetNavbarState();
    dismissAmplifyToast();
  });

  it('should prefill the names and keep Save and deploy disabled until a zip is chosen', async () => {
    // Arrange
    mockApi({});

    // Act
    await openPage();

    // Assert
    expect((screen.getByRole('textbox', { name: 'App name' }) as HTMLInputElement).value).toMatch(
      /^app\d{4}$/,
    );
    expect(screen.getByRole('textbox', { name: 'Branch name' })).toHaveValue('staging');
    expect(screen.getByRole('radio', { name: 'Drag and drop' })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Save and deploy' })).toBeDisabled();
  });

  it('should create the app, upload the zip and open the overview', async () => {
    // Arrange
    const fetchMock = mockApi({
      [`POST ${CREATE_PATH}`]: createdApp(),
      [`POST ${ZIP_PATH}`]: { status: 201, body: { job: makeJob({ status: 'PENDING' }) } },
      ...overviewRoutes(),
    });
    const user = userEvent.setup();
    await openPage();
    const appName = screen.getByRole('textbox', { name: 'App name' });
    await user.clear(appName);
    await user.type(appName, 'my-site');

    // Act
    fireEvent.change(screen.getByTestId('zip-file-input'), { target: { files: [zipFile()] } });
    expect(screen.getByText('site.zip')).toBeInTheDocument();
    expect(screen.getByText('Uploaded')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save and deploy' }));

    // Assert
    expect(await screen.findByText('my-site: Overview')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_PATH)).toEqual([
      { appName: 'my-site', branchName: 'staging' },
    ]);
    const upload = rawRequestInit(fetchMock, ZIP_PATH);
    expect(upload?.body).toBeInstanceOf(File);
    expect((upload?.headers as Record<string, string>)['Content-Type']).toBe('application/zip');
  });

  it('should refuse a file that is not a zip and let a picked zip be removed', async () => {
    // Arrange
    mockApi({});
    const user = userEvent.setup();
    await openPage();
    const input = screen.getByTestId('zip-file-input');

    // Act
    fireEvent.change(input, { target: { files: [new File(['x'], 'site.tar')] } });

    // Assert
    expect(screen.getByText('Choose a .zip file.')).toBeInTheDocument();
    fireEvent.change(input, { target: { files: [zipFile()] } });
    await user.click(screen.getByTestId('remove-zip-button'));
    expect(screen.getByRole('button', { name: 'Choose .zip folder' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save and deploy' })).toBeDisabled();
  });

  it('should show the zip alert as a heading with the manual deploys guide', async () => {
    // Arrange
    mockApi({});

    // Act
    await openPage();

    // Assert
    expect(
      screen.getByRole('heading', {
        level: 2,
        name: 'Zip the contents of your build output, not the top level folder',
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Read more/ })).toHaveAttribute(
      'href',
      'https://docs.aws.amazon.com/amplify/latest/userguide/manual-deploys.html',
    );
  });

  it('should open "Read more" in a new tab without an external icon', async () => {
    // Arrange
    mockApi({});

    // Act
    await openPage();

    // Assert
    const link = screen.getByRole('link', { name: 'Read more (opens in a new tab)' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.querySelector('svg')).toBeNull();
  });

  it('should offer a normal-size "Remove" on the uploaded zip', async () => {
    // Arrange
    mockApi({});
    await openPage();

    // Act
    fireEvent.change(screen.getByTestId('zip-file-input'), { target: { files: [zipFile()] } });

    // Assert
    const remove = screen.getByRole('button', { name: 'Remove' });
    expect(remove).not.toHaveClass('amplify-button--small');
    expect(screen.getByText('site.zip')).toBeInTheDocument();
  });

  it('should deploy an S3 prefix chosen in the picker', async () => {
    // Arrange
    const fetchMock = mockApi({
      '/api/s3/buckets': { body: { buckets: [{ name: 'lc-amp-site', region: 'us-east-1' }] } },
      '/api/s3/buckets/lc-amp-site/objects?prefix=': {
        body: {
          folders: [{ prefix: 'site/' }],
          objects: [
            { key: 'notes.txt', size: 1, lastModified: null, etag: '', storageClass: null },
            { key: 'site.zip', size: 1, lastModified: null, etag: '', storageClass: null },
          ],
          nextContinuationToken: null,
        },
      },
      [`POST ${CREATE_PATH}`]: createdApp(),
      [`POST ${SOURCE_PATH}`]: { status: 201, body: { job: makeJob({ status: 'PENDING' }) } },
      ...overviewRoutes(),
    });
    const user = userEvent.setup();
    await openPage();
    await user.click(screen.getByRole('radio', { name: 'Amazon S3' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Browse S3' }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Choose the S3 location of objects to host',
    });
    expect(within(dialog).getByRole('button', { name: 'Choose prefix' })).toBeDisabled();
    await user.click(await within(dialog).findByRole('button', { name: /lc-amp-site/ }));
    expect(
      await within(dialog).findByRole('radio', { name: 'Select site.zip' }),
    ).toBeInTheDocument();
    expect(within(dialog).queryByText('notes.txt')).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('radio', { name: 'Select site/' }));
    await user.click(within(dialog).getByRole('button', { name: 'Choose prefix' }));
    expect(screen.getByRole('textbox', { name: 'Enter S3 Source URI' })).toHaveValue(
      's3://lc-amp-site/site/',
    );
    await user.click(screen.getByRole('button', { name: 'Save and deploy' }));

    // Assert
    expect(await screen.findByText('my-site: Overview')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', SOURCE_PATH)).toEqual([
      { sourceUrl: 's3://lc-amp-site/site/', sourceUrlType: 'BUCKET_PREFIX' },
    ]);
  });

  it('should show "No buckets" when S3 is empty', async () => {
    // Arrange
    mockApi({ '/api/s3/buckets': { body: { buckets: [] } } });
    const user = userEvent.setup();
    await openPage();
    await user.click(screen.getByRole('radio', { name: 'Amazon S3' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Browse S3' }));

    // Assert
    expect(await screen.findByText('No buckets')).toBeInTheDocument();
  });

  it('should deploy a URL as a ZIP source and refuse a value that is not a URL', async () => {
    // Arrange
    const fetchMock = mockApi({
      [`POST ${CREATE_PATH}`]: createdApp(),
      [`POST ${SOURCE_PATH}`]: { status: 201, body: { job: makeJob({ status: 'PENDING' }) } },
      ...overviewRoutes(),
    });
    const user = userEvent.setup();
    await openPage();
    await user.click(screen.getByRole('radio', { name: 'Any URL' }));
    const url = screen.getByRole('textbox', { name: 'Resource URL' });

    // Act
    await user.type(url, 'not a url');
    await user.click(screen.getByRole('button', { name: 'Save and deploy' }));
    expect(
      screen.getByText('Enter an http:// or https:// URL to a .zip file.'),
    ).toBeInTheDocument();
    await user.clear(url);
    await user.type(url, 'https://example.com/site.zip');
    await user.click(screen.getByRole('button', { name: 'Save and deploy' }));

    // Assert
    expect(await screen.findByText('my-site: Overview')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_PATH)).toHaveLength(1);
    expect(getRequestBodies(fetchMock, 'POST', SOURCE_PATH)).toEqual([
      { sourceUrl: 'https://example.com/site.zip', sourceUrlType: 'ZIP' },
    ]);
  });

  it('should require the names and a branch name without spaces', async () => {
    // Arrange
    const fetchMock = mockApi({});
    const user = userEvent.setup();
    await openPage();
    await user.clear(screen.getByRole('textbox', { name: 'App name' }));
    const branch = screen.getByRole('textbox', { name: 'Branch name' });
    await user.clear(branch);
    await user.type(branch, 'my branch');
    fireEvent.change(screen.getByTestId('zip-file-input'), { target: { files: [zipFile()] } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save and deploy' }));

    // Assert
    expect(screen.getByText('Required')).toBeInTheDocument();
    expect(screen.getByText('A branch name cannot contain spaces.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', CREATE_PATH)).toHaveLength(0);
  });

  it('should show a red alert when the app cannot be created', async () => {
    // Arrange
    mockApi({
      [`POST ${CREATE_PATH}`]: {
        status: 503,
        body: errorBody('EMULATOR_UNREACHABLE', 'The emulator is not reachable.'),
      },
    });
    const user = userEvent.setup();
    await openPage();
    fireEvent.change(screen.getByTestId('zip-file-input'), { target: { files: [zipFile()] } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save and deploy' }));

    // Assert
    expect(await screen.findByText('The app could not be created')).toBeInTheDocument();
    expect(screen.getByText('The emulator is not reachable.')).toBeInTheDocument();
  });

  it('should keep the app and show a red toast on the overview when the deploy fails', async () => {
    // Arrange
    mockApi({
      [`POST ${CREATE_PATH}`]: createdApp(),
      [`POST ${ZIP_PATH}`]: { status: 400, body: errorBody('BadRequestException', 'Bad zip') },
      ...overviewRoutes(),
    });
    const user = userEvent.setup();
    await openPage();
    fireEvent.change(screen.getByTestId('zip-file-input'), { target: { files: [zipFile()] } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save and deploy' }));

    // Assert
    expect(await screen.findByText('my-site: Overview')).toBeInTheDocument();
    expect(
      screen.getByText('Created my-site, but the deployment failed: Bad zip'),
    ).toBeInTheDocument();
  });
});
