import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  countNewRoles,
  nameNewRole,
  NEW_ROLE_KEPT_TEXT,
  NEW_ROLE_ROUTES,
} from '../components/bedrock-component-test-utils';
import {
  DATA_SOURCES_API,
  KB_API,
  KB_DETAIL_API,
  dataSource,
  dataSourceWithSync,
  knowledgeBase,
  NO_BUCKET_MESSAGE,
  NO_BUCKET_RESPONSE,
} from './knowledge-bases-test-data';

const CREATE_PATH = '/bedrock/knowledge-bases/create-knowledge-base-managed';
const ROLES_API = '/api/bedrock/service-roles';
const NEW_ROLE_ARN =
  'arn:aws:iam::000000000000:role/AmazonBedrockExecutionRoleForKnowledgeBase_ab12';

function detailRoutes() {
  return {
    [`GET ${KB_DETAIL_API}`]: { body: { knowledgeBase: knowledgeBase({ status: 'CREATING' }) } },
    [`GET ${DATA_SOURCES_API}`]: { body: { dataSources: [dataSourceWithSync()] } },
    [`${KB_DETAIL_API}/tags`]: { body: { tags: {} } },
  };
}

describe('CreateManagedKnowledgeBasePage', () => {
  it('should fill in the console defaults', async () => {
    // Arrange
    mockApi({});

    // Act
    renderApp(CREATE_PATH);

    // Assert
    const nameInput = await screen.findByRole('textbox', { name: 'KB name' });
    expect((nameInput as HTMLInputElement).value).toMatch(
      /^knowledge-base-quick-start-[a-z0-9]{5}$/,
    );
    expect(screen.getByRole('textbox', { name: 'Data source name' })).toHaveValue(
      `${(nameInput as HTMLInputElement).value}-data-source`,
    );
    expect(screen.getByText(/Character count: 32\/100\./)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Amazon S3' })).toBeChecked();
    expect(screen.queryByRole('radio', { name: 'SharePoint Online' })).not.toBeInTheDocument();
  });

  it('should keep the data source name in step with the KB name until it is edited', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({});
    renderApp(CREATE_PATH);
    const nameInput = await screen.findByRole('textbox', { name: 'KB name' });

    // Act
    await user.clear(nameInput);
    await user.type(nameInput, 'hr-docs');

    // Assert
    expect(screen.getByRole('textbox', { name: 'Data source name' })).toHaveValue(
      'hr-docs-data-source',
    );
  });

  it('should refuse an invalid name and a missing S3 URI without calling the API', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({});
    renderApp(CREATE_PATH);
    const nameInput = await screen.findByRole('textbox', { name: 'KB name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'bad name');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    expect(await screen.findAllByText(/Use letters, numbers, _ and -\./)).toHaveLength(2);
    expect(screen.getByText('Enter the S3 URI of your source files.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', KB_API)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API)).toHaveLength(0);
  });

  it('should keep the closed section open while a too long description is corrected', async () => {
    const user = userEvent.setup();
    mockApi({});
    renderApp(CREATE_PATH);
    const section = await screen.findByRole('button', {
      name: 'Additional configurations - optional',
    });
    await user.click(section);
    const description = screen.getByRole('textbox', { name: 'Data source description' });
    fireEvent.change(description, { target: { value: 'x'.repeat(201) } });
    await user.click(section);
    expect(section).toHaveAttribute('aria-expanded', 'false');

    await user.click(screen.getByRole('button', { name: 'Create Knowledge Base' }));
    expect(section).toHaveAttribute('aria-expanded', 'true');

    fireEvent.change(description, { target: { value: 'Rules' } });
    expect(section).toHaveAttribute('aria-expanded', 'true');
  });

  it('should create the role, the Knowledge Base and its S3 data source, then open it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${ROLES_API}`]: {
        status: 201,
        body: { role: { name: 'role', arn: NEW_ROLE_ARN, servicePrincipals: [], createdAt: null } },
      },
      [`POST ${KB_API}`]: {
        status: 201,
        body: { knowledgeBase: knowledgeBase({ name: 'hr-docs' }) },
      },
      [`POST ${DATA_SOURCES_API}`]: { status: 201, body: { dataSource: dataSource() } },
      ...detailRoutes(),
    });
    renderApp(CREATE_PATH);
    const nameInput = await screen.findByRole('textbox', { name: 'KB name' });
    await user.clear(nameInput);
    await user.type(nameInput, 'hr-docs');
    await user.type(screen.getByRole('textbox', { name: 'S3 URI' }), 's3://lc-docs/docs/');
    await user.click(screen.getByRole('button', { name: 'Additional configurations' }));
    await user.type(screen.getByRole('textbox', { name: /KB description/ }), 'HR documents');
    await user.click(screen.getByRole('button', { name: 'Additional configurations - optional' }));
    await user.type(screen.getByRole('textbox', { name: 'Data source description' }), 'Rules');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    expect(await screen.findByText('Knowledge Base hr-docs created.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 2, name: /overview/ })).toBeInTheDocument();
    const [roleBody] = getRequestBodies(fetchMock, 'POST', ROLES_API) as Array<{
      roleName: string;
    }>;
    expect(roleBody?.roleName).toMatch(/^AmazonBedrockExecutionRoleForKnowledgeBase_[a-z0-9]{4}$/);
    expect(getRequestBodies(fetchMock, 'POST', KB_API)).toEqual([
      {
        type: 'MANAGED',
        name: 'hr-docs',
        description: 'HR documents',
        roleArn: NEW_ROLE_ARN,
        dataSourceS3Uri: 's3://lc-docs/docs/',
      },
    ]);
    expect(getRequestBodies(fetchMock, 'POST', DATA_SOURCES_API)).toEqual([
      {
        type: 'S3',
        name: 'hr-docs-data-source',
        description: 'Rules',
        s3Uri: 's3://lc-docs/docs/',
      },
    ]);
  });

  it('should open the Knowledge Base and report the error when its data source fails', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({
      [`POST ${ROLES_API}`]: {
        status: 201,
        body: { role: { name: 'role', arn: NEW_ROLE_ARN, servicePrincipals: [], createdAt: null } },
      },
      [`POST ${KB_API}`]: { status: 201, body: { knowledgeBase: knowledgeBase() } },
      [`POST ${DATA_SOURCES_API}`]: {
        status: 400,
        body: errorBody('ValidationException', 'Unsupported data source type.'),
      },
      ...detailRoutes(),
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'S3 URI' }), 's3://lc-docs/');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    expect(await screen.findByText('Failed to create the data source')).toBeInTheDocument();
    expect(screen.getByText('Unsupported data source type.')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { level: 1, name: 'lc-kb' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: /overview/ })).toBeInTheDocument();
  });

  it('should name a bucket that does not exist at the S3 URI and add nothing', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...NEW_ROLE_ROUTES, [`POST ${KB_API}`]: NO_BUCKET_RESPONSE });
    renderApp(CREATE_PATH);
    const field = await screen.findByRole('textbox', { name: 'S3 URI' });
    await user.type(field, 's3://lc-dosc/docs/');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    expect(await screen.findByText(NO_BUCKET_MESSAGE)).toBeInTheDocument();
    expect(field).toHaveAccessibleDescription(new RegExp(NO_BUCKET_MESSAGE));
    expect(getRequestBodies(fetchMock, 'POST', DATA_SOURCES_API)).toEqual([]);
  });

  it('should delete the new role again when the Knowledge Base is refused', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NEW_ROLE_ROUTES,
      [`POST ${KB_API}`]: {
        status: 409,
        body: errorBody('ConflictException', 'A knowledge base with the name already exists.'),
      },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'S3 URI' }), 's3://lc-docs/');
    await nameNewRole(user);
    await user.click(screen.getByRole('button', { name: 'Create Knowledge Base' }));
    const refusal = 'A knowledge base with the name already exists.';
    expect((await screen.findAllByText(refusal)).length).toBeGreaterThan(0);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    await waitFor(() => expect(getRequestBodies(fetchMock, 'POST', KB_API)).toHaveLength(2));
    await waitFor(() => expect(countNewRoles(fetchMock)).toEqual({ made: 2, deleted: 2 }));
  });

  it('should keep the new role when the Knowledge Base may have been created', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      ...NEW_ROLE_ROUTES,
      [`POST ${KB_API}`]: { status: 500, body: errorBody('InternalError', 'No answer.') },
    });
    renderApp(CREATE_PATH);
    await user.type(await screen.findByRole('textbox', { name: 'S3 URI' }), 's3://lc-docs/');
    await nameNewRole(user);

    // Act
    await user.click(screen.getByRole('button', { name: 'Create Knowledge Base' }));

    // Assert
    const message = `No answer. ${NEW_ROLE_KEPT_TEXT}`;
    expect((await screen.findAllByText(message)).length).toBeGreaterThan(0);
    expect(countNewRoles(fetchMock)).toEqual({ made: 1, deleted: 0 });
  });
});
