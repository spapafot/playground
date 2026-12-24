import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  mockApi,
  renderApp,
} from '../../../test/test-utils';

const PATH = '/api/s3/storage-lens-groups/logs';
const TAGS = { team: 'ops', 'aws:owner': 'stack' };
const GROUP = {
  name: 'logs',
  arn: 'arn:aws:s3:us-east-1:000000000000:storage-lens-group/logs',
  filter: {
    operator: 'and',
    prefixes: ['logs/'],
    suffixes: [],
    tags: [],
    objectAge: null,
    objectSize: null,
  },
  tags: TAGS,
};

async function openDialog(save: object) {
  const user = userEvent.setup();
  const fetchMock = mockApi({
    [PATH]: { body: { group: GROUP } },
    [`PUT ${PATH}/tags`]: save,
  });
  renderApp('/s3/lens-groups/group/logs');
  await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
  const dialog = await screen.findByRole('dialog');
  return { user, dialog, savedTags: () => getRequestBodies(fetchMock, 'PUT', `${PATH}/tags`) };
}

describe('Manage tags', () => {
  it('should show the tags of AWS and send the opened tags with the edited ones', async () => {
    const { user, dialog, savedTags } = await openDialog({ status: 204 });
    expect(within(dialog).getByText('aws:owner')).toBeInTheDocument();

    await user.type(within(dialog).getByDisplayValue('ops'), '-2');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(savedTags()).toEqual([{ tags: { team: 'ops-2' }, loaded: TAGS }]);
    });
  });

  it('should close without a request when nothing changed', async () => {
    const { user, dialog, savedTags } = await openDialog({ status: 204 });

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(savedTags()).toEqual([]);
  });

  it('should show a refused save in the dialog and keep what was typed', async () => {
    const { user, dialog } = await openDialog({
      status: 400,
      body: errorBody('InvalidTag', 'The tag is not valid.'),
    });

    await user.type(within(dialog).getByDisplayValue('ops'), '-2');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await expectErrorInDialog('Manage tags', {
      header: 'Failed to edit tags',
      message: 'The tag is not valid.',
    });
    expect(within(dialog).getByDisplayValue('ops-2')).toBeInTheDocument();
  });

  it('should open again without the error of the last try', async () => {
    const { user, dialog } = await openDialog({
      status: 400,
      body: errorBody('InvalidTag', 'The tag is not valid.'),
    });
    await user.type(within(dialog).getByDisplayValue('ops'), '-2');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    await within(dialog).findByText('The tag is not valid.');

    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));

    const reopened = await screen.findByRole('dialog');
    expect(within(reopened).getByDisplayValue('ops')).toBeInTheDocument();
    expect(within(reopened).queryByText('The tag is not valid.')).not.toBeInTheDocument();
  });
});
