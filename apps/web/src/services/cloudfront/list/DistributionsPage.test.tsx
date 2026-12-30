import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  errorBody,
  expectErrorInDialog,
  getRequestBodies,
  lateRoute,
  mockApi,
  renderApp,
} from '../../../test/test-utils';
import { DISTRIBUTION_ID, sampleRow } from '../cloudfront-test-data';

const LIST = '/api/cloudfront/distributions';
const STATE = `${LIST}/${DISTRIBUTION_ID}/state`;
const disabledRow = { ...sampleRow, isEnabled: false };

async function selectRow() {
  const user = userEvent.setup();
  renderApp('/cloudfront/distributions');
  await user.click(await screen.findByRole('radio', { name: `Select ${DISTRIBUTION_ID}` }));
  return user;
}

describe('DistributionsPage', () => {
  it('should show a distribution with its address to copy, not to click', async () => {
    mockApi({ [LIST]: { body: { distributions: [sampleRow] } } });

    renderApp('/cloudfront');

    const row = (await screen.findByRole('rowheader', { name: DISTRIBUTION_ID })).closest('tr')!;
    for (const text of ['shop', 'Enabled', 'Standard', 'www.example.com', '127.0.0.1:9300']) {
      expect(within(row).getByText(text)).toBeInTheDocument();
    }
    expect(within(row).getByRole('button', { name: 'Copy Domain name' })).toBeInTheDocument();
    expect(within(row).queryByRole('link', { name: '127.0.0.1:9300' })).not.toBeInTheDocument();
  });

  it('should say Deploying until a change is done', async () => {
    let reads = 0;
    mockApi({
      [LIST]: () => {
        reads += 1;
        const status = reads === 1 ? 'InProgress' : 'Deployed';
        return { body: { distributions: [{ ...sampleRow, status }] } };
      },
    });

    renderApp('/cloudfront/distributions');

    expect(await screen.findByText('Deploying')).toBeInTheDocument();
    expect(await screen.findByText(/January 0?5, 2027/, {}, { timeout: 4000 })).toBeInTheDocument();
  });

  it('should offer to create one when there is none', async () => {
    mockApi({ [LIST]: { body: { distributions: [] } } });

    renderApp('/cloudfront/distributions');

    expect(await screen.findByText('No distributions')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create distribution' })).toHaveLength(2);
  });

  it('should disable a distribution after a question', async () => {
    const fetchMock = mockApi({
      [LIST]: { body: { distributions: [sampleRow] } },
      [`PUT ${STATE}`]: { status: 204 },
    });
    const user = await selectRow();

    expect(screen.getByRole('button', { name: 'Delete' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    const dialog = screen.getByRole('dialog', { name: 'Disable distribution?' });
    await user.click(within(dialog).getByRole('button', { name: 'Disable' }));

    expect(
      await screen.findByText(`Distribution ${DISTRIBUTION_ID} was disabled.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', STATE)).toEqual([{ isEnabled: false }]);
  });

  it('should enable a distribution without a question', async () => {
    const fetchMock = mockApi({
      [LIST]: { body: { distributions: [disabledRow] } },
      [`PUT ${STATE}`]: { status: 204 },
    });
    const user = await selectRow();

    await user.click(screen.getByRole('button', { name: 'Enable' }));

    expect(
      await screen.findByText(`Distribution ${DISTRIBUTION_ID} was enabled.`),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', STATE)).toEqual([{ isEnabled: true }]);
  });

  it('should delete a disabled distribution, also when its row is gone first', async () => {
    let isDeleted = false;
    mockApi({
      [LIST]: () => ({ body: { distributions: isDeleted ? [] : [disabledRow] } }),
      '/api/services': lateRoute({ body: { services: [] } }),
      [`DELETE ${LIST}/${DISTRIBUTION_ID}`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    const user = await selectRow();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete distribution?' });
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(
      await screen.findByText(`Distribution ${DISTRIBUTION_ID} was deleted.`),
    ).toBeInTheDocument();
    expect(await screen.findByText('No distributions')).toBeInTheDocument();
  });

  it('should not delete a distribution before it is deployed as disabled', async () => {
    let status = 'InProgress';
    mockApi({ [LIST]: () => ({ body: { distributions: [{ ...disabledRow, status }] } }) });
    await selectRow();
    const button = screen.getByRole('button', { name: 'Delete' });

    expect(button).toHaveAttribute('aria-disabled', 'true');
    expect(
      screen.getByText('Wait until the change of the distribution is deployed.'),
    ).toBeInTheDocument();
    status = 'Deployed';

    await waitFor(() => expect(button).not.toHaveAttribute('aria-disabled', 'true'), {
      timeout: 4000,
    });
  });

  it('should drop the row of one that is gone, and say what of it is still there', async () => {
    const message = 'The distribution was deleted. Its log destinations were not: Busy';
    let isDeleted = false;
    mockApi({
      [LIST]: () => ({ body: { distributions: isDeleted ? [] : [disabledRow] } }),
      [`DELETE ${LIST}/${DISTRIBUTION_ID}`]: () => {
        isDeleted = true;
        return { status: 503, body: errorBody('Busy', message) };
      },
    });
    const user = await selectRow();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    await expectErrorInDialog('Delete distribution?', {
      header: 'Failed to delete distribution',
      message,
    });
    expect(await screen.findByText('No distributions')).toBeInTheDocument();
  });

  it('should show in the dialog why a distribution was not deleted', async () => {
    const message = 'The distribution you are trying to delete has not been disabled.';
    mockApi({
      [LIST]: { body: { distributions: [disabledRow] } },
      [`DELETE ${LIST}/${DISTRIBUTION_ID}`]: {
        status: 409,
        body: errorBody('DistributionNotDisabled', message),
      },
    });
    const user = await selectRow();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    await expectErrorInDialog('Delete distribution?', {
      header: 'Failed to delete distribution',
      message,
    });
  });
});
