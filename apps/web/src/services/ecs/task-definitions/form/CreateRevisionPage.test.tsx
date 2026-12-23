import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { getRequestBodies, mockApi, renderApp } from '../../../../test/test-utils';
import { EXECUTION_ROLE_ARN, revisionApiUrl, revisionDetail } from '../task-definitions-test-data';

const CREATE_REVISION_PATH = '/ecs/task-definitions/web/2/create-revision';
const REGISTER_API = '/api/ecs/task-definitions?createLogGroups=true';

describe('CreateRevisionPage', () => {
  it('should register the next revision with the values of the one it starts from', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      '/api/iam/roles': { body: { roles: [] } },
      [revisionApiUrl('web', 2)]: {
        body: revisionDetail('web', 2, { pidMode: 'task' }, { team: 'blue' }),
      },
      [`POST ${REGISTER_API}`]: { status: 201, body: revisionDetail('web', 3) },
      [revisionApiUrl('web', 3)]: { body: revisionDetail('web', 3) },
    });
    renderApp(CREATE_REVISION_PATH);
    const family = await screen.findByRole('textbox', { name: 'Task definition family' });
    expect(family).toHaveValue('web');
    expect(family).toHaveAttribute('readonly');
    const image = screen.getByRole('textbox', { name: 'Container - 1 image URI' });
    await user.clear(image);
    await user.type(image, 'nginx:1.27');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    expect(
      await screen.findByText('Task definition web:3 has been successfully created.'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', REGISTER_API)).toEqual([
      expect.objectContaining({
        family: 'web',
        pidMode: 'task',
        executionRoleArn: EXECUTION_ROLE_ARN,
        containerDefinitions: [expect.objectContaining({ name: 'Main', image: 'nginx:1.27' })],
        tags: [{ key: 'team', value: 'blue' }],
      }),
    ]);
  });

  it('should change a bind mount and keep the volume types that the form does not offer', async () => {
    // Arrange
    const user = userEvent.setup();
    const efsVolume = { name: 'shared', efsVolumeConfiguration: { fileSystemId: 'fs-1' } };
    const fetchMock = mockApi({
      '/api/iam/roles': { body: { roles: [] } },
      [revisionApiUrl('web', 2)]: {
        body: revisionDetail('web', 2, { volumes: [{ name: 'data', host: {} }, efsVolume] }),
      },
      [`POST ${REGISTER_API}`]: { status: 201, body: revisionDetail('web', 3) },
      [revisionApiUrl('web', 3)]: { body: revisionDetail('web', 3) },
    });
    renderApp(CREATE_REVISION_PATH);
    const [bindType, efsType] = await screen.findAllByRole('button', { name: / Volume type / });
    expect(efsType).toHaveTextContent('EFS');
    expect(efsType).toBeDisabled();

    // Act
    await user.click(bindType!);
    await user.click(await screen.findByRole('option', { name: /^Configure at deployment/ }));
    await user.click(screen.getByRole('button', { name: 'Create' }));

    // Assert
    await screen.findByText('Task definition web:3 has been successfully created.');
    expect(getRequestBodies(fetchMock, 'POST', REGISTER_API)).toEqual([
      expect.objectContaining({ volumes: [{ name: 'data', configuredAtLaunch: true }, efsVolume] }),
    ]);
  });

  it('should prefill the JSON mode with the registrable members only', async () => {
    // Arrange
    mockApi({ [revisionApiUrl('web', 2)]: { body: revisionDetail('web', 2) } });

    // Act
    renderApp(`${CREATE_REVISION_PATH}?mode=json`);

    // Assert
    expect(
      await screen.findByRole('heading', { level: 1, name: /Create new revision with JSON/ }),
    ).toBeInTheDocument();
    const editor = screen.getByLabelText('Task definition JSON') as HTMLTextAreaElement;
    const json = JSON.parse(editor.value) as Record<string, unknown>;
    expect(json).toMatchObject({
      family: 'web',
      cpu: '1024',
      executionRoleArn: EXECUTION_ROLE_ARN,
    });
    expect(json).not.toHaveProperty('taskDefinitionArn');
    expect(json).not.toHaveProperty('revision');
    expect(json).not.toHaveProperty('compatibilities');
  });
});
