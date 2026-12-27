import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { createGroupSummary, createInlinePolicy, iamApiUrls } from '../iam-test-data';
import {
  CONDITION_POLICY_DOCUMENT,
  LOSSY_CONDITION_EDITS,
  openJsonPolicyEditor,
} from '../policy-form/policy-editor-test-utils';
import { CATALOG_ROUTE } from '../policy-visual/policy-actions-test-data';

const GROUP_NAME = 'readers';
const GROUP_API_PATH = iamApiUrls.group(GROUP_NAME);
const DOCUMENT = JSON.stringify({
  Version: '2012-10-17',
  Statement: [{ Effect: 'Allow', Action: 's3:GetObject', Resource: '*' }],
});

function mockGroupApi(extraRoutes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    [GROUP_API_PATH]: { body: { group: createGroupSummary(GROUP_NAME) } },
    [`${GROUP_API_PATH}/policies`]: { body: { policies: [createInlinePolicy('existing')] } },
    ...extraRoutes,
  });
}

describe('CreateInlinePolicyPage', () => {
  it('should embed the policy in the group under the chosen name', async () => {
    // Arrange
    const user = userEvent.setup();
    const putPath = `${GROUP_API_PATH}/inline-policies/s3-read`;
    const fetchMock = mockGroupApi({ [`PUT ${putPath}`]: { status: 204 } });
    renderApp(`/iam/groups/${GROUP_NAME}?tab=permissions`);
    await user.click(await screen.findByRole('button', { name: 'Add permissions' }));
    await user.click(screen.getByRole('menuitem', { name: 'Create inline policy' }));
    fireEvent.change(await openJsonPolicyEditor(), {
      target: { value: DOCUMENT },
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(await screen.findByLabelText('Policy name'), 's3-read');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findByText('Policy s3-read created.')).toBeVisible();
    expect(getRequestBodies(fetchMock, 'PUT', putPath)).toEqual([
      { document: DOCUMENT, loaded: null },
    ]);
  });

  it('should refuse a name the group already uses for an inline policy', async () => {
    // Arrange
    const user = userEvent.setup();
    const fetchMock = mockGroupApi();
    renderApp(`/iam/groups/${GROUP_NAME}/inline-policy`);
    fireEvent.change(await openJsonPolicyEditor(), {
      target: { value: DOCUMENT },
    });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    await user.type(await screen.findByLabelText('Policy name'), 'existing');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(
      await screen.findByText('readers already has an inline policy named existing.'),
    ).toBeVisible();
    expect(
      getRequestBodies(fetchMock, 'PUT', `${GROUP_API_PATH}/inline-policies/existing`),
    ).toEqual([]);
  });

  it('should show a name that was taken meanwhile on the name field', async () => {
    // Arrange
    const user = userEvent.setup();
    const message = 'The group readers already has an inline policy s3-read. Nothing was saved.';
    mockGroupApi({
      [`PUT ${GROUP_API_PATH}/inline-policies/s3-read`]: {
        status: 409,
        body: errorBody('EntityAlreadyExists', message),
      },
    });
    renderApp(`/iam/groups/${GROUP_NAME}/inline-policy`);
    fireEvent.change(await openJsonPolicyEditor(), { target: { value: DOCUMENT } });
    await user.click(screen.getByRole('button', { name: 'Next' }));
    const nameField = await screen.findByLabelText('Policy name');
    await user.type(nameField, 's3-read');

    // Act
    await user.click(screen.getByRole('button', { name: 'Create policy' }));

    // Assert
    expect(await screen.findByText(message)).toBeVisible();
    await user.type(nameField, '-2');
    expect(screen.queryByText(message)).not.toBeInTheDocument();
  });

  it.each(LOSSY_CONDITION_EDITS)(
    'should keep the user on the editor while %s',
    async (_title, edit, message) => {
      // Arrange
      const user = userEvent.setup();
      mockGroupApi(CATALOG_ROUTE);
      renderApp(`/iam/groups/${GROUP_NAME}/inline-policy`);
      fireEvent.change(await openJsonPolicyEditor(), {
        target: { value: CONDITION_POLICY_DOCUMENT },
      });
      await user.click(screen.getByRole('button', { name: 'Visual' }));
      await screen.findByRole('textbox', { name: 'Condition value 1' });

      // Act
      await edit(user);
      await user.click(screen.getByRole('button', { name: 'Next' }));

      // Assert
      expect(screen.getByText(message)).toBeVisible();
      expect(screen.queryByLabelText('Policy name')).not.toBeInTheDocument();
    },
  );

  it('should keep the user on the editor while the JSON is invalid', async () => {
    // Arrange
    const user = userEvent.setup();
    mockGroupApi();
    renderApp(`/iam/groups/${GROUP_NAME}/inline-policy`);
    fireEvent.change(await openJsonPolicyEditor(), {
      target: { value: '{"Version": ' },
    });

    // Act
    await user.click(screen.getByRole('button', { name: 'Next' }));

    // Assert
    expect(screen.getByLabelText('Policy editor')).toBeVisible();
    expect(screen.queryByLabelText('Policy name')).not.toBeInTheDocument();
  });
});
