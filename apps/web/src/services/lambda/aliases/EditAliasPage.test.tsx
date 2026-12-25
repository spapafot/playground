import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { changedElsewhere } from '../../../test/changed-elsewhere';
import { getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import {
  createFunctionAlias,
  createFunctionDetail,
  createFunctionVersion,
  functionApiUrl,
} from '../lambda-test-data';

const FUNCTION_NAME = 'my-function';
const ALIAS_URL = functionApiUrl(FUNCTION_NAME, '/aliases/live');

describe('EditAliasPage', () => {
  it('should keep the typed weight when the second version changed elsewhere, then save it', async () => {
    // Arrange
    const user = userEvent.setup();
    const alias = createFunctionAlias(FUNCTION_NAME, 'live', {
      additionalVersionWeights: { 2: 25 },
    });
    const fetchMock = mockApi({
      [functionApiUrl(FUNCTION_NAME)]: { body: { function: createFunctionDetail(FUNCTION_NAME) } },
      [functionApiUrl(FUNCTION_NAME, '/versions')]: {
        body: {
          versions: ['1', '2', '3'].map((version) => createFunctionVersion(FUNCTION_NAME, version)),
        },
      },
      ...changedElsewhere({
        read: ALIAS_URL,
        save: `PATCH ${ALIAS_URL}`,
        before: { alias },
        after: { alias: { ...alias, additionalVersionWeights: { 3: 10 } } },
        saved: { body: { alias } },
      }),
    });
    renderApp(`/lambda/functions/${FUNCTION_NAME}/aliases/live/edit`);
    const weight = await screen.findByRole('spinbutton', { name: 'Weight' });
    fireEvent.change(weight, { target: { value: '55' } });

    // Act
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByText(/Version 3 gets 10% of the invocations now/)).toBeVisible();
    expect(weight).toHaveValue(55);
    await user.click(screen.getByRole('button', { name: 'Save' }));

    // Assert
    expect(await screen.findByText('Successfully updated alias live.')).toBeVisible();
    const additionalVersion = { version: '2', weight: 55 };
    expect(getRequestBodies(fetchMock, 'PATCH', ALIAS_URL)).toEqual([
      { additionalVersion, loaded: { additionalVersionWeights: { 2: 25 } } },
      { additionalVersion, loaded: { additionalVersionWeights: { 3: 10 } } },
    ]);
  });
});
