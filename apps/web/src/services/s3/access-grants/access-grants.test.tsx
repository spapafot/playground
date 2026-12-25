import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import type {
  AccessGrant,
  AccessGrantsInstance,
  AccessGrantsLocation,
} from './access-grants-types';

const ROLE_ARN = 'arn:aws:iam::000000000000:role/grants';
const INSTANCE: AccessGrantsInstance = {
  id: 'default',
  arn: 'arn:aws:s3:us-east-1:000000000000:access-grants/default',
  creationDate: '2026-12-01T10:00:00.000Z',
  policy: null,
  tags: {},
};
const LOCATION: AccessGrantsLocation = {
  id: 'location-1',
  arn: `${INSTANCE.arn}/location/location-1`,
  scope: 's3://demo',
  roleArn: ROLE_ARN,
  creationDate: '2026-12-01T10:00:00.000Z',
};
const DEFAULT_LOCATION: AccessGrantsLocation = { ...LOCATION, id: 'default', scope: 's3://' };
const GRANT: AccessGrant = {
  id: 'grant-1',
  arn: `${INSTANCE.arn}/grant/grant-1`,
  locationId: LOCATION.id,
  scope: 's3://demo/logs/*',
  permission: 'READWRITE',
  granteeType: 'ATTRIBUTE',
  granteeId: 'aws:TransactionContext/IdentityProvider/department=Finance',
  creationDate: '2026-12-01T10:00:00.000Z',
};
const API = '/api/s3/access-grants';
const PAGE = '/s3/access-grants';

describe('S3 Access Grants page', () => {
  it('should create the instance when the account has none', async () => {
    const user = userEvent.setup();
    let isCreated = false;
    const fetchMock = mockApi({
      [`${API}/instance`]: () => ({ body: { instance: isCreated ? INSTANCE : null } }),
      [`POST ${API}/instance`]: () => {
        isCreated = true;
        return { status: 201, body: { instance: INSTANCE } };
      },
      [`${API}/grants`]: { body: { grants: [] } },
    });
    renderApp(PAGE);

    await user.click(
      await screen.findByRole('button', { name: 'Create S3 Access Grants instance' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Create instance' }));

    expect(
      await screen.findByText('Successfully created S3 Access Grants instance.'),
    ).toBeInTheDocument();
    expect(await screen.findByText("This instance doesn't have any grants.")).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API}/instance`)).toEqual([{}]);
  });

  it('should list grants with a short attribute and delete one', async () => {
    const user = userEvent.setup();
    let isDeleted = false;
    mockApi({
      [`${API}/instance`]: { body: { instance: INSTANCE } },
      [`${API}/grants`]: () => ({ body: { grants: isDeleted ? [] : [GRANT] } }),
      [`DELETE ${API}/grants/grant-1`]: () => {
        isDeleted = true;
        return { status: 204 };
      },
    });
    renderApp(PAGE);

    expect(await screen.findByText('department=Finance')).toBeInTheDocument();
    expect(screen.getByText('Read, Write')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Select grant-1' }));
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Delete' }));

    expect(await screen.findByText('Successfully deleted grant "grant-1"')).toBeInTheDocument();
  });

  it('should say why a location with grants stays registered', async () => {
    const user = userEvent.setup();
    mockApi({
      [`${API}/instance`]: { body: { instance: INSTANCE } },
      [`${API}/locations`]: { body: { locations: [LOCATION] } },
      [`DELETE ${API}/locations/location-1`]: {
        status: 400,
        body: errorBody('AccessGrantsLocationNotEmptyError', 'The location has grants'),
      },
    });
    renderApp(`${PAGE}?tab=locations`);

    await user.click(await screen.findByRole('radio', { name: 'Select location-1' }));
    await user.click(screen.getByRole('button', { name: 'Deregister' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'confirm');
    await user.click(within(dialog).getByRole('button', { name: 'Deregister' }));

    expect(await within(dialog).findByText('The location has grants')).toBeInTheDocument();
  });

  it('should change the role of a location', async () => {
    const user = userEvent.setup();
    const otherRole = {
      name: 'other',
      arn: `${ROLE_ARN}-other`,
      servicePrincipals: ['access-grants.s3.amazonaws.com'],
      createdAt: null,
    };
    const fetchMock = mockApi({
      [`${API}/instance`]: { body: { instance: INSTANCE } },
      [`${API}/locations`]: { body: { locations: [LOCATION] } },
      [`${API}/service-roles`]: {
        body: { roles: [{ ...otherRole, name: 'grants', arn: ROLE_ARN }, otherRole] },
      },
      [`PUT ${API}/locations/location-1`]: { status: 204 },
    });
    renderApp(`${PAGE}?tab=locations`);

    await user.click(await screen.findByRole('radio', { name: 'Select location-1' }));
    await user.click(screen.getByRole('button', { name: 'Edit IAM role' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(await within(dialog).findByRole('button', { name: /Service role grants/ }));
    await user.click(await screen.findByRole('option', { name: /other/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    expect(await screen.findByText('Successfully edited location "s3://demo"')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'PUT', `${API}/locations/location-1`)).toEqual([
      { roleArn: otherRole.arn },
    ]);
  });

  it('should send nothing when the role of a location was not changed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`${API}/instance`]: { body: { instance: INSTANCE } },
      [`${API}/locations`]: { body: { locations: [LOCATION] } },
      [`${API}/service-roles`]: { body: { roles: [] } },
      [`PUT ${API}/locations/location-1`]: { status: 204 },
    });
    renderApp(`${PAGE}?tab=locations`);
    await user.click(await screen.findByRole('radio', { name: 'Select location-1' }));
    await user.click(screen.getByRole('button', { name: 'Edit IAM role' }));
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(getRequestBodies(fetchMock, 'PUT', `${API}/locations/location-1`)).toEqual([]);
  });
});

describe('when there is no S3 Access Grants instance', () => {
  it.each([
    { page: 'register-location', button: 'Register location', action: 'register a location' },
    { page: 'create-grant', button: 'Create grant', action: 'create a grant' },
  ])('should point to creating the instance instead of $page', async ({ page, button, action }) => {
    const fetchMock = mockApi({ [`${API}/instance`]: { body: { instance: null } } });

    renderApp(`${PAGE}/${page}`);

    expect(await screen.findByText('No S3 Access Grants instance')).toBeInTheDocument();
    expect(
      screen.getByText(`Create an S3 Access Grants instance before you ${action}.`, {
        exact: false,
      }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open S3 Access Grants' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: button })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.map(([url]) => String(url))).not.toContain(`${API}/locations`);
  });
});

describe('Register location', () => {
  it('should create the role and register the scope', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`POST ${API}/service-roles`]: {
        status: 201,
        body: { role: { name: 'grants', arn: ROLE_ARN, servicePrincipals: [], createdAt: null } },
      },
      [`POST ${API}/locations`]: { status: 201, body: { location: { id: 'location-1' } } },
      [`${API}/instance`]: { body: { instance: INSTANCE } },
      [`${API}/locations`]: { body: { locations: [LOCATION] } },
    });
    renderApp(`${PAGE}/register-location`);

    const scope = await screen.findByRole('textbox', { name: 'Location scope' });
    await user.type(scope, 'demo');
    await user.click(screen.getByRole('button', { name: 'Register location' }));
    expect(
      await screen.findByText('Enter s3://, or an S3 URI such as s3://bucket/prefix.'),
    ).toBeInTheDocument();
    await user.clear(scope);
    await user.type(scope, 's3://demo');
    await user.click(screen.getByRole('button', { name: 'Register location' }));

    expect(
      await screen.findByText('Successfully registered location "s3://demo"'),
    ).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API}/locations`)).toEqual([
      { scope: 's3://demo', roleArn: ROLE_ARN },
    ]);
  });
});

describe('Create grant', () => {
  it('should ask for a narrower scope on the default location', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`${API}/locations`]: { body: { locations: [DEFAULT_LOCATION, LOCATION] } },
      [`${API}/instance`]: { body: { instance: INSTANCE } },
      [`${API}/grants`]: { body: { grants: [GRANT] } },
      [`POST ${API}/grants`]: { status: 201, body: { grant: { id: 'grant-1' } } },
    });
    renderApp(`${PAGE}/create-grant`);

    await user.click(await screen.findByRole('button', { name: /Location/ }));
    await user.click(await screen.findByRole('option', { name: /default/ }));
    await user.click(screen.getByRole('button', { name: 'Create grant' }));
    expect(await screen.findByText(/A grant on s3:\/\/ must narrow the scope/)).toBeVisible();
    await user.type(screen.getByRole('textbox', { name: /Subprefix/ }), 'demo/*');
    expect(screen.getByText('s3://demo/*')).toBeInTheDocument();
    await user.click(screen.getByRole('checkbox', { name: /^Write/ }));
    await user.click(screen.getByRole('radio', { name: 'Attribute' }));
    await user.type(screen.getByRole('textbox', { name: 'Key' }), 'department');
    await user.type(screen.getByRole('textbox', { name: 'Value' }), 'Finance');
    await user.click(screen.getByRole('button', { name: 'Create grant' }));

    expect(await screen.findByText('Successfully created grant "grant-1"')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API}/grants`)).toEqual([
      {
        locationId: 'default',
        subprefix: 'demo/*',
        permission: 'READWRITE',
        granteeType: 'ATTRIBUTE',
        granteeId: 'aws:TransactionContext/IdentityProvider/department=Finance',
      },
    ]);
  });

  it('should take only the ARN of an IAM principal', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({
      [`${API}/instance`]: { body: { instance: INSTANCE } },
      [`${API}/locations`]: { body: { locations: [LOCATION] } },
    });
    renderApp(`${PAGE}/create-grant`);

    await user.click(await screen.findByRole('radio', { name: 'IAM principal' }));
    await user.type(screen.getByRole('textbox', { name: 'IAM principal ARN' }), 'jane');
    await user.click(screen.getByRole('button', { name: 'Create grant' }));

    expect(await screen.findByText('Enter the ARN of an IAM user or role.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', `${API}/grants`)).toEqual([]);
  });
});

describe('Access Grants location and grant tags', () => {
  it('should load and replace the tags of a location', async () => {
    const user = userEvent.setup();
    const tagsPath = `${API}/locations/location-1/tags`;
    const fetchMock = mockApi({
      [`${API}/instance`]: { body: { instance: INSTANCE } },
      [`${API}/locations`]: { body: { locations: [LOCATION] } },
      [tagsPath]: { body: { tags: { team: 'storage' } } },
      [`PUT ${tagsPath}`]: { status: 204 },
    });
    renderApp(`${PAGE}?tab=locations`);

    await user.click(await screen.findByRole('radio', { name: 'Select location-1' }));
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(await within(dialog).findByDisplayValue('storage'), '-2');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => {
      expect(getRequestBodies(fetchMock, 'PUT', tagsPath)).toEqual([
        { tags: { team: 'storage-2' }, loaded: { team: 'storage' } },
      ]);
    });
  });

  it('should show why the tags of a grant could not be loaded', async () => {
    const user = userEvent.setup();
    mockApi({
      [`${API}/instance`]: { body: { instance: INSTANCE } },
      [`${API}/grants`]: { body: { grants: [GRANT] } },
      [`${API}/locations`]: { body: { locations: [LOCATION] } },
      [`${API}/grants/grant-1/tags`]: {
        status: 404,
        body: errorBody('AccessGrantNotFound', 'The grant does not exist'),
      },
    });
    renderApp(PAGE);

    await user.click(await screen.findByRole('radio', { name: 'Select grant-1' }));
    await user.click(screen.getByRole('button', { name: 'Manage tags' }));

    expect(
      await within(await screen.findByRole('dialog')).findByText('The grant does not exist'),
    ).toBeInTheDocument();
  });
});
