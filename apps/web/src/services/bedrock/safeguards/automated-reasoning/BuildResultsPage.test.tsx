import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { errorBody, mockApi, renderApp } from '../../../../test/test-utils';
import {
  POLICY_API,
  POLICY_ID,
  WORKFLOW_ID,
  buildResults,
  buildWorkflow,
  definition,
  policySummary,
} from '../safeguards-test-data';

const POLICY_PATH = `/bedrock/automated-reasoning/${POLICY_ID}`;
const PAGE_PATH = `${POLICY_PATH}/builds/${WORKFLOW_ID}`;
const BUILDS_API = `${POLICY_API}/build-workflows`;
const BUILD_API = `${BUILDS_API}/${WORKFLOW_ID}`;

function mockBuildApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [`GET ${POLICY_API}`]: { body: { policy: policySummary() } },
    [`GET ${BUILD_API}`]: { body: { buildWorkflow: buildWorkflow() } },
    [`GET ${BUILD_API}/results`]: { body: { results: buildResults() } },
    ...routes,
  });
}

afterEach(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('BuildResultsPage', () => {
  it('should show the build, its quality report and its definition', async () => {
    // Arrange
    mockBuildApi();

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: `Build ${WORKFLOW_ID}` }),
    ).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Quality report' }),
    ).toBeInTheDocument();
    expect(screen.getByText('EmploymentType: FULL_TIME')).toBeInTheDocument();
    expect(screen.getByText('bonusDays')).toBeInTheDocument();
    expect(screen.getByText('A00000000001, A00000000002')).toBeInTheDocument();
    expect(screen.getByRole('rowheader', { name: 'A00000000001' })).toBeInTheDocument();
    expect(screen.queryByRole('table', { name: 'Scenarios' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'lc-policy' })).toHaveAttribute('href', POLICY_PATH);
  });

  it('should list the scenarios of a build that generated them', async () => {
    // Arrange
    mockBuildApi({
      [`GET ${BUILD_API}/results`]: {
        body: {
          results: buildResults({
            scenarios: [
              {
                expression: '(= monthlyAccrual 0)',
                alternateExpression: 'A part-time employee accrues nothing.',
                expectedResult: 'VALID',
                ruleIds: ['A00000000001'],
              },
            ],
          }),
        },
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    const table = await screen.findByRole('table', { name: 'Scenarios' });
    expect(
      within(table).getByRole('rowheader', { name: 'A part-time employee accrues nothing.' }),
    ).toBeInTheDocument();
    expect(within(table).getByRole('cell', { name: 'Valid' })).toBeInTheDocument();
  });

  it('should save the source document with the bytes that were uploaded', async () => {
    // Arrange
    const user = userEvent.setup();
    const saved: Blob[] = [];
    URL.createObjectURL = (blob: Blob | MediaSource) => {
      saved.push(blob as Blob);
      return 'blob:document';
    };
    URL.revokeObjectURL = () => undefined;
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    mockBuildApi({
      [`GET ${BUILD_API}/results`]: {
        body: {
          results: buildResults({ sourceDocuments: [{ assetId: 'asset-1', name: 'leave.pdf' }] }),
        },
      },
      [`GET ${BUILD_API}/source-documents/asset-1`]: {
        body: { document: { name: 'leave.pdf', contentType: 'pdf', contentBase64: 'AP8Q' } },
      },
    });
    renderApp(PAGE_PATH);

    // Act
    await user.click(await screen.findByRole('button', { name: 'Download leave.pdf' }));

    // Assert
    await vi.waitFor(() => expect(click).toHaveBeenCalledTimes(1));
    expect(saved[0]?.type).toBe('application/pdf');
    expect(saved[0]?.size).toBe(3);
  });

  it('should wait for a running build and offer no delete', async () => {
    // Arrange
    const fetchMock = mockBuildApi({
      [`GET ${BUILD_API}`]: { body: { buildWorkflow: buildWorkflow({ status: 'BUILDING' }) } },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(
      await screen.findByText('The results appear when the build completes.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveAttribute('aria-disabled', 'true');
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).endsWith(`${WORKFLOW_ID}/results`)),
    ).toBe(false);
  });

  it('should delete the build that it shows and return to the policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const deletePath = `${BUILD_API}?updatedAt=${encodeURIComponent('2026-11-20T10:01:12.000Z')}`;
    const fetchMock = mockBuildApi({
      [`DELETE ${deletePath}`]: { status: 204 },
      [`GET ${BUILDS_API}`]: { body: { buildWorkflows: [] } },
      [`${POLICY_API}/definition`]: { body: { definition: definition() } },
      [`${POLICY_API}/versions`]: { body: { versions: [] } },
      [`${POLICY_API}/tags`]: { body: { tags: {} } },
    });
    renderApp(PAGE_PATH);
    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete build' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');

    // Act
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText(`Build ${WORKFLOW_ID} was deleted.`)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-policy' })).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.filter(([, init]) => init?.method === 'DELETE').map(([url]) => url),
    ).toEqual([deletePath]);
  });

  it('should say that the build does not exist', async () => {
    // Arrange
    mockBuildApi({
      [`GET ${BUILD_API}`]: {
        status: 404,
        body: errorBody('ResourceNotFoundException', 'No such build.'),
      },
    });

    // Act
    renderApp(PAGE_PATH);

    // Assert
    expect(await screen.findByText('Build not found')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View the policy' })).toHaveAttribute(
      'href',
      POLICY_PATH,
    );
  });
});
