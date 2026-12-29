import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { errorBody, mockApi } from '../test/test-utils';
import { type ServiceRoleOption, serviceRolesQueryKey } from './service-role';
import { ServiceRoleField, ServiceRoleSelect } from './ServiceRoleField';

const SERVICE_ID = 'bedrock';
const ROLES_ROUTE = `/api/${SERVICE_ID}/service-roles`;
const PRINCIPAL = 'bedrock.amazonaws.com';
const ROLE_ARN = 'arn:aws:iam::000000000000:role/service-role/lc-stored';
const OTHER_ARN = 'arn:aws:iam::000000000000:role/lc-other';

function role(arn: string): ServiceRoleOption {
  const name = arn.split('/').at(-1) ?? '';
  return { name, arn, servicePrincipals: [PRINCIPAL], createdAt: null };
}

function createQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } });
}

function renderField(roleArn: string | null, queryClient = createQueryClient()): QueryClient {
  render(
    <QueryClientProvider client={queryClient}>
      <ServiceRoleField
        value={{ mode: 'existing', roleArn }}
        onChange={vi.fn()}
        defaultRoleName="lc-new"
        serviceId={SERVICE_ID}
        servicePrincipal={PRINCIPAL}
      />
    </QueryClientProvider>,
  );
  return queryClient;
}

const chosenRole = () => screen.getByRole('button', { name: /^Service role/ });

/** Waits until the list was read and the field shows what follows from it. */
async function settle(queryClient: QueryClient): Promise<void> {
  await act(async () => {
    await vi.waitFor(() => expect(queryClient.isFetching()).toBe(0));
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** Lets a test answer the request for the roles when it wants to. */
function holdRoles() {
  let answer: (roles: ServiceRoleOption[]) => void = () => undefined;
  const response = new Promise<ServiceRoleOption[]>((resolve) => (answer = resolve));
  const fetchMock = vi.fn(async () => Response.json({ roles: await response }));
  vi.stubGlobal('fetch', fetchMock);
  return async (roles: ServiceRoleOption[], queryClient: QueryClient) => {
    answer(roles);
    await settle(queryClient);
  };
}

describe('ServiceRoleField', () => {
  it('should show the name of a listed role', async () => {
    mockApi({ [ROLES_ROUTE]: { body: { roles: [role(OTHER_ARN), role(ROLE_ARN)] } } });
    const queryClient = renderField(ROLE_ARN);
    await settle(queryClient);
    expect(chosenRole()).toHaveTextContent(/^lc-stored$/);
  });

  it('should ask for a role when none is stored', async () => {
    mockApi({ [ROLES_ROUTE]: { body: { roles: [role(OTHER_ARN)] } } });
    const queryClient = renderField(null);
    await settle(queryClient);
    expect(chosenRole()).toHaveTextContent('Choose a service role');
  });

  it('should call a stored role deleted only once the list was loaded', async () => {
    const answerRoles = holdRoles();
    const queryClient = renderField(ROLE_ARN);
    expect(chosenRole()).toHaveTextContent(/^lc-stored$/);
    await answerRoles([role(OTHER_ARN)], queryClient);
    expect(chosenRole()).toHaveTextContent('lc-stored (deleted)');
  });

  it('should not call a role deleted that is newer than the list of an earlier form', async () => {
    const answerRoles = holdRoles();
    const queryClient = createQueryClient();
    queryClient.setQueryData(serviceRolesQueryKey(SERVICE_ID), [role(OTHER_ARN)]);
    renderField(ROLE_ARN, queryClient);
    expect(chosenRole()).toHaveTextContent(/^lc-stored$/);
    await answerRoles([role(OTHER_ARN), role(ROLE_ARN)], queryClient);
    expect(chosenRole()).toHaveTextContent(/^lc-stored$/);
  });

  it('should show the name alone while only the list of an earlier form is there', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
    queryClient.setQueryData(serviceRolesQueryKey(SERVICE_ID), [role(OTHER_ARN)]);
    renderField(ROLE_ARN, queryClient);
    await settle(queryClient);
    expect(chosenRole()).toHaveTextContent(/^lc-stored$/);
  });

  it('should show the name alone while the list is loaded again', async () => {
    mockApi({ [ROLES_ROUTE]: { body: { roles: [] } } });
    const queryClient = renderField(ROLE_ARN);
    await settle(queryClient);
    expect(chosenRole()).toHaveTextContent('lc-stored (deleted)');
    const answerRoles = holdRoles();
    act(() => void queryClient.invalidateQueries());
    await vi.waitFor(() => expect(chosenRole()).toHaveTextContent(/^lc-stored$/));
    await answerRoles([], queryClient);
    expect(chosenRole()).toHaveTextContent('lc-stored (deleted)');
  });

  it('should show the name alone when the list could not be loaded again', async () => {
    mockApi({ [ROLES_ROUTE]: { status: 503, body: errorBody('EMULATOR_UNREACHABLE', 'Down') } });
    const queryClient = createQueryClient();
    queryClient.setQueryData(serviceRolesQueryKey(SERVICE_ID), [role(OTHER_ARN)]);
    renderField(ROLE_ARN, queryClient);
    await settle(queryClient);
    expect(chosenRole()).toHaveTextContent(/^lc-stored$/);
  });

  it.each(['arn:aws:iam::111122223333:role/lc-shared', 'arn:aws:iam:::role/lc-shared'])(
    'should show the name alone of %s, which is not of this account',
    async (arn) => {
      mockApi({ [ROLES_ROUTE]: { body: { roles: [role(OTHER_ARN)] } } });
      const queryClient = renderField(arn);
      await settle(queryClient);
      expect(chosenRole()).toHaveTextContent(/^lc-shared$/);
    },
  );
});

describe('ServiceRoleSelect', () => {
  it('should keep its name for assistive technology when the form shows no label', async () => {
    mockApi({ [ROLES_ROUTE]: { body: { roles: [role(OTHER_ARN)] } } });
    const queryClient = createQueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <ServiceRoleSelect
          roleArn={null}
          onChange={vi.fn()}
          serviceId={SERVICE_ID}
          servicePrincipal={PRINCIPAL}
          isLabelHidden
          placeholder="Choose an existing role"
        />
      </QueryClientProvider>,
    );
    await settle(queryClient);
    expect(chosenRole()).toHaveTextContent('Choose an existing role');
    expect(screen.getByText('Service role')).not.toBeVisible();
  });
});
