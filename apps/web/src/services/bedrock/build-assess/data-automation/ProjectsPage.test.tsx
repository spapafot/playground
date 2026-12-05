import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import {
  API,
  createProjectSummary,
  PAGES,
  PROJECT_ARN,
  PROJECT_ID,
} from '../build-assess-test-data';

describe('ProjectsPage', () => {
  it('should show the console empty state and keep Delete disabled', async () => {
    // Arrange
    mockApi({ [API.projects]: { body: { projects: [] } } });

    // Act
    renderApp(PAGES.projects);

    // Assert
    expect(await screen.findByText('No projects to display')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Create a new BDA Project' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Delete' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByText('How BDA Project works')).toBeVisible();
    expect(document.title).toBe('Data Automation Projects | Amazon Bedrock | us-east-1');
  });

  it('should list each project with its description, id and status', async () => {
    // Arrange
    mockApi({
      [API.projects]: {
        body: { projects: [createProjectSummary({ status: 'IN_PROGRESS' })] },
      },
    });

    // Act
    renderApp(PAGES.projects);

    // Assert
    const link = await screen.findByRole('link', { name: 'lc-invoices' });
    expect(link).toHaveAttribute('href', PAGES.project(PROJECT_ARN));
    const row = within(screen.getByRole('row', { name: /lc-invoices/ }));
    expect(row.getByText('Invoices and receipts')).toBeInTheDocument();
    expect(row.getByText(PROJECT_ID)).toBeInTheDocument();
    expect(row.getByText('In progress')).toBeInTheDocument();
    expect(
      screen.getByRole('columnheader', { name: /Last modified \(UTC[+-]\d\d:\d\d\)/ }),
    ).toBeVisible();
  });

  it('should delete the selected project after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    let deleted = false;
    const fetchMock = mockApi({
      [API.projects]: () => ({
        body: { projects: deleted ? [] : [createProjectSummary()] },
      }),
      [`DELETE ${API.project(PROJECT_ARN)}`]: () => {
        deleted = true;
        return { status: 204 };
      },
    });
    renderApp(PAGES.projects);
    await user.click(await screen.findByRole('radio', { name: 'Select lc-invoices' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete project lc-invoices?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Project lc-invoices deleted.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'DELETE', API.project(PROJECT_ARN))).toHaveLength(1);
    expect(await screen.findByText('No projects to display')).toBeVisible();
  });
});
