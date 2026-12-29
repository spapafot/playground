import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { mockApi, renderApp } from '../../../test/test-utils';
import { cloudformationPaths } from '../cloudformation-paths';
import { stackIdOf } from '../cloudformation-test-data';

const EXPORTS = [
  { name: 'shop/queue', value: 'orders', stackId: stackIdOf('shop') },
  { name: 'mail-topic', value: 'letters', stackId: stackIdOf('mail') },
];
const ROUTES = {
  'GET /api/cloudformation/exports': { body: { exports: EXPORTS } },
  'GET /api/cloudformation/exports/shop%2Fqueue/imports': { body: { stackNames: ['mail'] } },
  'GET /api/cloudformation/exports/mail-topic/imports': { body: { stackNames: [] } },
};

describe('ExportsPage', () => {
  it('should show the stacks that import the selected export', async () => {
    const user = userEvent.setup();
    mockApi(ROUTES);
    renderApp(cloudformationPaths.exports);
    const exports = within(await screen.findByRole('grid', { name: 'Exports' }));
    expect(await exports.findByRole('link', { name: 'shop' })).toHaveAttribute(
      'href',
      cloudformationPaths.stack(stackIdOf('shop')),
    );

    await user.click(exports.getByRole('radio', { name: 'Select mail-topic' }));
    expect(await screen.findByText('No stack imports this output')).toBeInTheDocument();
    await user.click(exports.getByRole('radio', { name: 'Select shop/queue' }));

    const imports = within(
      await screen.findByRole('grid', { name: 'Stacks that import shop/queue' }),
    );
    expect(await imports.findByRole('link', { name: 'mail' })).toBeInTheDocument();
  });

  it('should open with the export of a link', async () => {
    mockApi(ROUTES);
    renderApp(cloudformationPaths.export('shop/queue'));

    expect(await screen.findByRole('radio', { name: 'Select shop/queue' })).toBeChecked();
    expect(
      await screen.findByRole('grid', { name: 'Stacks that import shop/queue' }),
    ).toBeInTheDocument();
  });

  it('should say that the export of a link is gone', async () => {
    mockApi(ROUTES);
    renderApp(cloudformationPaths.export('old-queue'));

    expect(await screen.findByText(/There is no export old-queue/)).toBeInTheDocument();
  });

  it('should say when there are none', async () => {
    mockApi({ 'GET /api/cloudformation/exports': { body: { exports: [] } } });
    renderApp(cloudformationPaths.exports);

    expect(await screen.findByText('No exports')).toBeInTheDocument();
  });
});
