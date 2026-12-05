import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createHttpApiDetail } from '../apigateway-test-data';

const api = createHttpApiDetail();
const API_PATH = `/api/apigateway/http-apis/${api.id}`;
const REIMPORT_PATH = `/apigateway/apis/http/${api.id}/reimport`;
const DEFINITION = JSON.stringify({
  openapi: '3.0.1',
  info: { title: 'imported-api', version: '1.0' },
  paths: { '/plain': { post: { responses: { 200: { description: 'OK' } } } } },
});
const WARNING = "No integration defined for route 'POST /plain'";

function mockReimportApi() {
  return mockApi({
    [API_PATH]: { body: { api } },
    [`${API_PATH}/routes`]: { body: { routes: [] } },
    [`${API_PATH}/integrations`]: { body: { integrations: [] } },
    [`PUT ${API_PATH}/definition`]: {
      body: { api: { ...api, name: 'imported-api' }, warnings: [WARNING] },
    },
  });
}

describe('ReimportApiPage', () => {
  it('should show the console breadcrumbs, which file Reimport under Create API', async () => {
    // Arrange
    mockReimportApi();

    // Act
    renderApp(REIMPORT_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: 'Reimport API' })).toBeVisible();
    const breadcrumbs = within(screen.getByRole('navigation', { name: 'Breadcrumbs' }));
    expect(breadcrumbs.getByRole('link', { name: 'Create API' })).toBeInTheDocument();
    expect(breadcrumbs.getAllByText('Reimport API').length).toBeGreaterThan(0);
  });

  it('should replace the API with the pasted definition and report its warnings', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockReimportApi();
    renderApp(REIMPORT_PATH);
    const editor = await screen.findByRole('textbox', { name: 'OpenAPI 3 definition' });

    // Act
    fireEvent.change(editor, { target: { value: DEFINITION } });
    await user.click(screen.getByRole('checkbox', { name: 'Fail on warnings' }));
    await user.click(screen.getByRole('button', { name: 'Replace API' }));

    // Assert
    expect(
      await screen.findByText(`Successfully reimported API imported-api (${api.id}).`),
    ).toBeVisible();
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/definition`)).toEqual([
      { body: DEFINITION, failOnWarnings: true },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: 'Routes' })).toBeVisible();
  });

  it('should refuse a YAML definition, which the emulator cannot read', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockReimportApi();
    renderApp(REIMPORT_PATH);
    const editor = await screen.findByRole('textbox', { name: 'OpenAPI 3 definition' });

    // Act
    fireEvent.change(editor, { target: { value: 'openapi: 3.0.1\npaths: {}\n' } });
    await user.click(screen.getByRole('button', { name: 'Replace API' }));

    // Assert
    expect(await screen.findByText(/Enter the definition as JSON/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API_PATH}/definition`)).toHaveLength(0);
  });

  it('should load the chosen file into the editor', async () => {
    // Arrange
    const user = userEvent.setup();
    mockReimportApi();
    renderApp(REIMPORT_PATH);
    const editor = await screen.findByRole('textbox', { name: 'OpenAPI 3 definition' });
    const file = new File([DEFINITION], 'openapi.json', { type: 'application/json' });

    // Act
    await user.upload(screen.getByLabelText(/Select an OpenAPI 3 definition file/), file);

    // Assert
    await expect.poll(() => (editor as HTMLTextAreaElement).value).toBe(DEFINITION);
  });
});
