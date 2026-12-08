import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  describedTaskDefinition,
  revisionApiUrl,
  revisionSummary,
} from './task-definitions-test-data';

const FAMILY_PATH = '/ecs/task-definitions/web';
const FAMILY_API = '/api/ecs/task-definitions/web';

describe('FamilyPage', () => {
  it('should list the active revisions newest first', async () => {
    // Arrange
    mockApi({
      [FAMILY_API]: {
        body: {
          revisions: [
            revisionSummary('web', 3),
            revisionSummary('web', 2, 'INACTIVE'),
            revisionSummary('web', 1),
          ],
        },
      },
    });

    // Act
    renderApp(FAMILY_PATH);

    // Assert
    expect(await screen.findByRole('heading', { level: 1, name: /^web/ })).toBeInTheDocument();
    const links = await screen.findAllByRole('link', { name: /^web:\d$/ });
    expect(links.map((link) => link.textContent)).toEqual(['web:3', 'web:1']);
  });

  it('should deregister the selected active revision', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [FAMILY_API]: { body: { revisions: [revisionSummary('web', 1)] } },
      [`POST ${revisionApiUrl('web', 1, '/deregister')}`]: {
        body: { taskDefinition: describedTaskDefinition('web', 1, { status: 'INACTIVE' }) },
      },
    });
    renderApp(FAMILY_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select web:1' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Deregister' }));
    const dialog = await screen.findByRole('dialog', { name: 'Deregister web:1?' });
    await user.click(within(dialog).getByRole('button', { name: 'Deregister' }));

    // Assert
    expect(await screen.findByText('Deregistered web:1.')).toBeInTheDocument();
    expect(
      getRequestBodies(fetchMock, 'POST', revisionApiUrl('web', 1, '/deregister')),
    ).toHaveLength(1);
  });

  it('should delete an inactive revision after the typed confirmation', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [FAMILY_API]: { body: { revisions: [revisionSummary('web', 2, 'INACTIVE')] } },
      [`DELETE ${revisionApiUrl('web', 2)}`]: { status: 204 },
    });
    renderApp(FAMILY_PATH);
    await user.click(await screen.findByRole('button', { name: /Filter status/ }));
    await user.click(await screen.findByRole('option', { name: 'Inactive' }));
    await user.click(await screen.findByRole('checkbox', { name: 'Select web:2' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog', { name: 'Delete web:2?' });
    await user.type(within(dialog).getByRole('textbox'), 'delete');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    // Assert
    expect(await screen.findByText('Deleted web:2.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', revisionApiUrl('web', 2))).toHaveLength(1);
  });

  it('should not offer Delete for an active revision', async () => {
    // Arrange
    const user = userEvent.setup();
    mockApi({ [FAMILY_API]: { body: { revisions: [revisionSummary('web', 1)] } } });
    renderApp(FAMILY_PATH);
    await user.click(await screen.findByRole('checkbox', { name: 'Select web:1' }));

    // Act
    await user.click(screen.getByRole('button', { name: 'Actions' }));

    // Assert
    expect(await screen.findByRole('menuitem', { name: /Delete/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
  });

  it('should show the not found state for an unknown family', async () => {
    // Arrange
    mockApi({
      [FAMILY_API]: { status: 404, body: errorBody('TaskDefinitionNotFound', 'No revisions') },
    });

    // Act
    renderApp(FAMILY_PATH);

    // Assert
    expect(await screen.findByText('Task definition not found')).toBeInTheDocument();
  });
});
