import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../../test/test-utils';
import { API, PAGES } from '../build-assess-test-data';

describe('DataAutomationOverviewPage', () => {
  it('should offer the blueprints, projects and libraries steps without the demo', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp(PAGES.dataAutomation);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Data Automation' })).toBeVisible();
    expect(screen.getByText('Custom output setup')).toBeVisible();
    expect(screen.getByText('Project configuration')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Manage libraries' })).toBeVisible();
    expect(screen.queryByText('Quick start with demo')).toBeNull();
    expect(screen.queryByText('Try demo')).toBeNull();
    expect(document.title).toBe('Data Automation overview | Amazon Bedrock | us-east-1');
  });

  it('should open Projects from "Set up projects"', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [API.projects]: { body: { projects: [] } } });
    renderApp(PAGES.dataAutomation);

    // Act
    await user.click(await screen.findByRole('link', { name: 'Set up projects' }));

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Projects' })).toBeVisible();
  });
});
