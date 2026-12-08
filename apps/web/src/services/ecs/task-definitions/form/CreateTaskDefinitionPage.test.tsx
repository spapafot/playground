import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { EXECUTION_ROLE_ARN, revisionApiUrl, revisionDetail } from '../task-definitions-test-data';

const CREATE_PATH = '/ecs/task-definitions/create';
const REGISTER_API = '/api/ecs/task-definitions?createLogGroups=true';
const ROLES_API = '/api/iam/roles';
const EXECUTION_ROLE = { roleName: 'ecsTaskExecutionRole', arn: EXECUTION_ROLE_ARN };

async function enterFamily(user: ReturnType<typeof userEvent.setup>, family: string) {
  const input = await screen.findByRole('textbox', { name: 'Task definition family' });
  await user.clear(input);
  await user.type(input, family);
}

describe('CreateTaskDefinitionPage', () => {
  it('should open with a generated family and the captured defaults', async () => {
    // Arrange
    mockApi({ [ROLES_API]: { body: { roles: [] } } });

    // Act
    renderApp(CREATE_PATH);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: /Create new task definition/ }),
    ).toBeInTheDocument();
    const family = screen.getByRole('textbox', { name: 'Task definition family' });
    expect((family as HTMLInputElement).value).toMatch(/^[a-z]+-[a-z]+-[a-z0-9]{6}$/);
    expect(screen.getByRole('checkbox', { name: /AWS Fargate/ })).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Container - 1 name' })).toHaveValue('Main');
    expect(screen.getByRole('checkbox', { name: /Use log collection/ })).toBeChecked();
    expect(screen.getByText('You can add up to 9 more containers.')).toBeInTheDocument();
  });

  it('should refuse to create a container without an image', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({ [ROLES_API]: { body: { roles: [] } } });
    renderApp(CREATE_PATH);
    await screen.findByRole('textbox', { name: 'Container - 1 image URI' });

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Enter an image URI.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', REGISTER_API)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API)).toHaveLength(0);
  });

  it('should create the default execution role, register and open the revision', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${ROLES_API}`]: { body: { roles: [] } },
      [`POST ${ROLES_API}`]: { status: 201, body: { role: EXECUTION_ROLE } },
      [`POST ${REGISTER_API}`]: { status: 201, body: revisionDetail('lc-web', 1) },
      [revisionApiUrl('lc-web', 1)]: { body: revisionDetail('lc-web', 1) },
    });
    renderApp(CREATE_PATH);
    await enterFamily(user, 'lc-web');
    await user.type(
      screen.getByRole('textbox', { name: 'Container - 1 image URI' }),
      'nginx:latest',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('Task definition lc-web:1 has been successfully created.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API)).toEqual([
      expect.objectContaining({
        roleName: 'ecsTaskExecutionRole',
        policyArns: ['arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy'],
      }),
    ]);
    expect(getRequestBodies(fetchMock, 'POST', REGISTER_API)).toEqual([
      {
        family: 'lc-web',
        requiresCompatibilities: ['FARGATE'],
        networkMode: 'awsvpc',
        runtimePlatform: { operatingSystemFamily: 'LINUX', cpuArchitecture: 'X86_64' },
        cpu: '1024',
        memory: '3072',
        executionRoleArn: EXECUTION_ROLE_ARN,
        containerDefinitions: [
          {
            name: 'Main',
            image: 'nginx:latest',
            essential: true,
            portMappings: [
              { containerPort: 80, protocol: 'tcp', name: 'main-80-tcp', appProtocol: 'http' },
            ],
            logConfiguration: {
              logDriver: 'awslogs',
              options: {
                'awslogs-group': '/ecs/lc-web',
                'awslogs-region': 'us-east-1',
                'awslogs-stream-prefix': 'ecs',
                'awslogs-create-group': 'true',
              },
            },
          },
        ],
      },
    ]);
    expect(await screen.findByRole('heading', { level: 1, name: /^lc-web:1/ })).toBeInTheDocument();
  });

  it('should use an existing ecsTaskExecutionRole instead of creating it', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`GET ${ROLES_API}`]: { body: { roles: [EXECUTION_ROLE] } },
      [`POST ${REGISTER_API}`]: {
        status: 400,
        body: errorBody('ClientException', 'Invalid image.'),
      },
    });
    renderApp(CREATE_PATH);
    await user.type(
      await screen.findByRole('textbox', { name: 'Container - 1 image URI' }),
      'nginx:latest',
    );

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(await screen.findByText('Failed to create task definition')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ROLES_API)).toHaveLength(0);
    expect(getRequestBodies(fetchMock, 'POST', REGISTER_API)).toEqual([
      expect.objectContaining({ executionRoleArn: EXECUTION_ROLE_ARN }),
    ]);
  });

  describe('with JSON', () => {
    it('should prefill a template and register the edited JSON', async () => {
      // Arrange
      const fetchMock = mockApi({
        [`GET ${ROLES_API}`]: { body: { roles: [] } },
        [`POST ${REGISTER_API}`]: { status: 201, body: revisionDetail('lc-json', 1) },
        [revisionApiUrl('lc-json', 1)]: { body: revisionDetail('lc-json', 1) },
      });
      renderApp(`${CREATE_PATH}?mode=json`);
      const editor = await screen.findByLabelText('Task definition JSON');
      const template = JSON.parse((editor as HTMLTextAreaElement).value) as Record<string, unknown>;
      // Without ecsTaskExecutionRole the template leaves log collection out
      expect(template).not.toHaveProperty('executionRoleArn');
      expect(JSON.stringify(template)).not.toContain('awslogs');
      const edited = { ...template, family: 'lc-json', revision: 4, status: 'ACTIVE' };

      // Act
      fireEvent.change(editor, { target: { value: JSON.stringify(edited) } });
      fireEvent.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(
        await screen.findByText('Task definition lc-json:1 has been successfully created.'),
      ).toBeInTheDocument();
      expect(getRequestBodies(fetchMock, 'POST', REGISTER_API)).toEqual([
        { ...template, family: 'lc-json' },
      ]);
    });

    it('should show the API error under the editor', async () => {
      // Arrange
      mockApi({
        [`GET ${ROLES_API}`]: { body: { roles: [] } },
        [`POST ${REGISTER_API}`]: {
          status: 400,
          body: errorBody('ClientException', 'No Fargate configuration exists for given values.'),
        },
      });
      renderApp(`${CREATE_PATH}?mode=json`);
      await screen.findByLabelText('Task definition JSON');

      // Act
      fireEvent.click(screen.getByRole('button', { name: 'Create' }));

      // Assert
      expect(
        await screen.findByText('No Fargate configuration exists for given values.'),
      ).toBeInTheDocument();
    });
  });
});
