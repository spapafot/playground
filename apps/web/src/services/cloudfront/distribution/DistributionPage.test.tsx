import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, renderApp } from '../../../test/test-utils';
import {
  DISTRIBUTION_API,
  DISTRIBUTION_ID,
  DISTRIBUTION_PATH,
  mockChangedElsewhere,
  mockCloudFront,
  sampleDistribution,
} from '../cloudfront-test-data';

const ERRORS = `${DISTRIBUTION_API}/error-responses`;
const INVALIDATIONS = `${DISTRIBUTION_API}/invalidations`;
const invalidation = { id: 'I1', status: 'Completed', createdAt: '2027-01-05T10:00:00.000Z' };

describe('the page of a distribution', () => {
  it('should show the settings, with the name in the heading and the ID in the breadcrumb', async () => {
    mockCloudFront();

    renderApp(DISTRIBUTION_PATH);

    expect(await screen.findByRole('heading', { name: /^shop/ })).toBeInTheDocument();
    const breadcrumbs = screen.getByRole('navigation', { name: 'Breadcrumbs' });
    expect(within(breadcrumbs).getAllByText(DISTRIBUTION_ID)).not.toHaveLength(0);
    for (const text of ['Use only North America and Europe', 'index.html', 'No domains']) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
    expect(screen.getByRole('button', { name: 'Copy Distribution domain name' })).toBeVisible();
  });

  it('should tell a missing distribution from one that could not be read', async () => {
    let status = 500;
    mockCloudFront({
      [DISTRIBUTION_API]: () => ({ status, body: errorBody('Failure', 'It failed.') }),
    });
    const user = userEvent.setup();
    renderApp(DISTRIBUTION_PATH);

    expect(await screen.findByText('It failed.', {}, { timeout: 8000 })).toBeInTheDocument();
    status = 404;
    await user.click(screen.getByRole('button', { name: 'Retry' }));

    expect(await screen.findByText('Distribution not found')).toBeInTheDocument();
  });

  it('should disable the distribution, wait until it is deployed, and delete it', async () => {
    let state = { isEnabled: true, status: 'Deployed' };
    const fetchMock = mockCloudFront({
      [DISTRIBUTION_API]: () => ({ body: { distribution: { ...sampleDistribution, ...state } } }),
      [`PUT ${DISTRIBUTION_API}/state`]: () => {
        state = { isEnabled: false, status: 'InProgress' };
        return { status: 204 };
      },
      [`DELETE ${DISTRIBUTION_API}`]: { status: 204 },
    });
    const user = userEvent.setup();
    renderApp(DISTRIBUTION_PATH);

    await user.click(await screen.findByRole('button', { name: 'Disable' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Disable' }));
    expect(await screen.findByText(/was disabled/)).toBeInTheDocument();
    const deleteButton = screen.getByRole('button', { name: 'Delete' });
    expect(deleteButton).toHaveAttribute('aria-disabled', 'true');
    state = { isEnabled: false, status: 'Deployed' };
    await waitFor(() => expect(deleteButton).not.toHaveAttribute('aria-disabled', 'true'), {
      timeout: 4000,
    });
    await user.click(deleteButton);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText(/was deleted/)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /^Distributions/ })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${DISTRIBUTION_API}/state`)).toEqual([
      { isEnabled: false },
    ]);
  });

  it('should keep the dialog of a delete that failed halfway, and then say it is gone', async () => {
    const message = 'The distribution was deleted. Its log destinations were not: Busy';
    let isDeleted = false;
    mockCloudFront({
      [DISTRIBUTION_API]: () =>
        isDeleted
          ? { status: 404, body: errorBody('NoSuchDistribution', 'Gone') }
          : { body: { distribution: { ...sampleDistribution, isEnabled: false } } },
      [`DELETE ${DISTRIBUTION_API}`]: () => {
        isDeleted = true;
        return { status: 503, body: errorBody('Busy', message) };
      },
    });
    const user = userEvent.setup();
    renderApp(DISTRIBUTION_PATH);

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));
    expect(await within(dialog).findByText(message)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));

    expect(await screen.findByText('Distribution not found')).toBeInTheDocument();
  });

  it('should change the name, which is a tag', async () => {
    const TAGS = `${DISTRIBUTION_API}/tags`;
    const fetchMock = mockCloudFront({ [`PUT ${TAGS}`]: { status: 204 } });
    const user = userEvent.setup();
    renderApp(DISTRIBUTION_PATH);

    for (const change of ['-2', '{Control>}a{/Control}{Backspace}']) {
      await user.click(await screen.findByRole('button', { name: 'Edit name' }));
      const dialog = screen.getByRole('dialog', { name: 'Edit name' });
      await user.type(within(dialog).getByRole('textbox'), change);
      await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
      await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    }

    const loaded = sampleDistribution.tags;
    expect(getRequestBodies(fetchMock, 'PUT', TAGS)).toEqual([
      { tags: { Name: 'shop-2', team: 'web' }, loaded },
      { tags: { team: 'web' }, loaded },
    ]);
  });

  it('should link the certificate to its page', async () => {
    const certificateArn = 'arn:aws:acm:us-east-1:000000000000:certificate/shop-1';
    const settings = { ...sampleDistribution.settings, certificateArn };
    mockCloudFront({}, { ...sampleDistribution, settings });

    renderApp(DISTRIBUTION_PATH);

    expect(await screen.findByRole('link', { name: certificateArn })).toHaveAttribute(
      'href',
      expect.stringContaining('/acm/'),
    );
  });

  it('should save tags with those that the dialog was opened with', async () => {
    const TAGS = `${DISTRIBUTION_API}/tags`;
    const fetchMock = mockCloudFront({ [`PUT ${TAGS}`]: { status: 204 } });
    const user = userEvent.setup();
    renderApp(`${DISTRIBUTION_PATH}?tab=tags`);

    await user.click(await screen.findByRole('button', { name: 'Manage tags' }));
    const dialog = screen.getByRole('dialog', { name: 'Manage tags' });
    await user.type(within(dialog).getAllByRole('textbox', { name: /^Value/ })[1]!, '-2');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('The tags were updated.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', TAGS)).toEqual([
      { tags: { Name: 'shop', team: 'web-2' }, loaded: sampleDistribution.tags },
    ]);
  });
});

describe('error pages', () => {
  it('should create a custom error response for a code that has none', async () => {
    const fetchMock = mockCloudFront({
      [`POST ${ERRORS}`]: { status: 201, body: { errorResponse: { errorCode: 403 } } },
    });
    const user = userEvent.setup();
    renderApp(`${DISTRIBUTION_PATH}/errors/create`);

    await user.click(await screen.findByRole('button', { name: /^HTTP error code/ }));
    expect(await screen.findByRole('option', { name: /^404/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await user.click(screen.getByRole('option', { name: /^403/ }));
    await user.click(screen.getByRole('radio', { name: 'Yes' }));
    await user.type(screen.getByRole('textbox', { name: /^Response page path/ }), 'index.html');
    await user.click(screen.getByRole('button', { name: 'Create custom error response' }));
    expect(screen.getByText(/^Enter a path that starts with a slash/)).toBeInTheDocument();
    await user.clear(screen.getByRole('textbox', { name: /^Response page path/ }));
    await user.type(screen.getByRole('textbox', { name: /^Response page path/ }), '/index.html');
    await user.click(screen.getByRole('button', { name: /^HTTP Response code/ }));
    await user.click(await screen.findByRole('option', { name: /^200/ }));
    await user.click(screen.getByRole('button', { name: 'Create custom error response' }));

    expect(await screen.findByText('Custom error response 403 was created.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', ERRORS)).toEqual([
      { errorCode: 403, minTtl: 10, pagePath: '/index.html', responseCode: '200' },
    ]);
  });

  it('should not undo a change that was made elsewhere', async () => {
    const changed = { errorCode: 404, minTtl: 10, pagePath: '/lost.html', responseCode: '200' };
    const fetchMock = mockChangedElsewhere('/error-responses', {
      ...sampleDistribution,
      errorResponses: [changed],
    });
    const user = userEvent.setup();
    renderApp(`${DISTRIBUTION_PATH}/errors/404/edit`);

    await user.type(await screen.findByRole('textbox', { name: /^Error caching/ }), '0');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText(/^The custom error response changed/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: /^Response page path/ })).toHaveValue('/lost.html');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(getRequestBodies(fetchMock, 'PUT', ERRORS)).toHaveLength(2));
    expect(getRequestBodies(fetchMock, 'PUT', ERRORS)[1]).toEqual({
      ...changed,
      minTtl: 100,
      loaded: changed,
    });
  });

  it('should delete a custom error response', async () => {
    mockCloudFront({ [`DELETE ${ERRORS}/503`]: { status: 204 } });
    const user = userEvent.setup();
    renderApp(`${DISTRIBUTION_PATH}?tab=errors`);

    await user.click(await screen.findByRole('radio', { name: 'Select 503' }));
    await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1)!);
    await user.type(within(screen.getByRole('dialog')).getByRole('textbox'), 'delete');
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Custom error response 503 was deleted.')).toBeInTheDocument();
  });
});

describe('invalidations', () => {
  it('should create one and follow it until it is completed', async () => {
    let reads = 0;
    const paths = ['/images/*', '/index.html'];
    const fetchMock = mockCloudFront({
      [`POST ${INVALIDATIONS}`]: {
        status: 201,
        body: { invalidation: { ...invalidation, status: 'InProgress', paths } },
      },
      [`${INVALIDATIONS}/I1`]: () => {
        reads += 1;
        const status = reads === 1 ? 'InProgress' : 'Completed';
        return { body: { invalidation: { ...invalidation, status, paths } } };
      },
    });
    const user = userEvent.setup();
    renderApp(`${DISTRIBUTION_PATH}/invalidations/create`);

    const field = await screen.findByRole('textbox', { name: /^Object paths to invalidate/ });
    await user.type(field, '/a*b');
    await user.click(screen.getByRole('button', { name: 'Create invalidation' }));
    expect(screen.getByText(/can have a wildcard only at its end/)).toBeInTheDocument();
    await user.clear(field);
    await user.type(field, '/images/*{Enter}{Enter}/index.html{Enter}/images/*');
    await user.click(screen.getByRole('button', { name: 'Create invalidation' }));

    expect(await screen.findByText('In progress')).toBeInTheDocument();
    expect(await screen.findByText('Completed', {}, { timeout: 4000 })).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', INVALIDATIONS)).toEqual([{ paths }]);
  });

  it('should copy the paths of an earlier one', async () => {
    mockCloudFront({
      [INVALIDATIONS]: { body: { invalidations: [invalidation] } },
      [`${INVALIDATIONS}/I1`]: { body: { invalidation: { ...invalidation, paths: ['/a', '/b'] } } },
    });
    const user = userEvent.setup();
    renderApp(`${DISTRIBUTION_PATH}?tab=invalidations`);

    await user.click(await screen.findByRole('radio', { name: 'Select I1' }));
    await user.click(screen.getByRole('button', { name: 'Copy to new' }));

    expect(await screen.findByRole('textbox', { name: /^Object paths to invalidate/ })).toHaveValue(
      '/a\n/b',
    );
  });

  it('should say so when the invalidation to copy is missing', async () => {
    mockCloudFront({
      [`${INVALIDATIONS}/I9`]: { status: 404, body: errorBody('NoSuchInvalidation', 'Missing.') },
    });

    renderApp(`${DISTRIBUTION_PATH}/invalidations/create?copy=I9`);

    expect(await screen.findByText('Invalidation not found')).toBeInTheDocument();
  });
});
