import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { errorBody, getRequestBodies, mockApi, renderApp } from '../../../test/test-utils';
import { wafPaths } from '../waf-paths';
import {
  distributionCandidate,
  protectedCandidate,
  protectedLoadBalancer,
  restApiCandidate,
  WEB_ACL_ROUTE,
  webAclDetail,
  webAclKey,
  webAclRoutes,
} from '../waf-test-data';

const RESOURCES_ROUTE = `${WEB_ACL_ROUTE}/resources`;
const DISASSOCIATE_ROUTE = `${RESOURCES_ROUTE}?arn=${encodeURIComponent(protectedLoadBalancer.arn)}`;

const routes = {
  ...webAclRoutes,
  [`GET ${RESOURCES_ROUTE}`]: { body: { resources: [protectedLoadBalancer] } },
  '/api/waf/resources?scope=REGIONAL': {
    body: { resources: [restApiCandidate, protectedCandidate] },
  },
};

const openPanel = () => renderApp(wafPaths.webAcl(webAclKey, 'resources'));

describe('the resources of a web ACL', () => {
  it('should add resources and say which web ACL one of them leaves', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...routes, [`POST ${RESOURCES_ROUTE}`]: { status: 204 } });
    openPanel();

    await user.click(await screen.findByRole('button', { name: 'Add regional resources' }));
    const dialog = await screen.findByRole('dialog', { name: 'Select resources to protect' });
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Select other-lb' }));
    await user.click(within(dialog).getByRole('checkbox', { name: 'Select orders - dev' }));
    expect(within(dialog).getByText(/other-lb is protected by old\./)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    expect(await screen.findByText(/shop now protects/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RESOURCES_ROUTE)).toEqual([
      {
        resources: [
          { arn: protectedCandidate.arn, webAclArn: protectedCandidate.webAcl?.arn },
          { arn: restApiCandidate.arn, webAclArn: null },
        ],
      },
    ]);
  });

  it('should replace the web ACL that a resource got elsewhere, after saying so', async () => {
    const user = userEvent.setup();
    const webAcl = {
      arn: 'arn:aws:wafv2:us-east-1:000000000000:regional/webacl/new/2',
      name: 'new',
    };
    let hasChanged = false;
    const fetchMock = mockApi({
      ...routes,
      '/api/waf/resources?scope=REGIONAL': () => ({
        body: { resources: [{ ...restApiCandidate, webAcl: hasChanged ? webAcl : null }] },
      }),
      [`POST ${RESOURCES_ROUTE}`]: () => {
        if (hasChanged) return { status: 204 };
        hasChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It has another web ACL.') };
      },
    });
    openPanel();

    await user.click(await screen.findByRole('button', { name: 'Add regional resources' }));
    const dialog = await screen.findByRole('dialog', { name: 'Select resources to protect' });
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Select orders - dev' }));
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(await within(dialog).findByText('It has another web ACL.')).toBeInTheDocument();
    expect(within(dialog).getByText(/orders - dev is protected by new\./)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));

    expect(await screen.findByText(/shop now protects/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RESOURCES_ROUTE)).toEqual([
      { resources: [{ arn: restApiCandidate.arn, webAclArn: null }] },
      { resources: [{ arn: restApiCandidate.arn, webAclArn: webAcl.arn }] },
    ]);
  });

  it('should name a web ACL that a chosen resource got before the list was refreshed', async () => {
    const user = userEvent.setup();
    let { webAcl } = restApiCandidate;
    const fetchMock = mockApi({
      ...routes,
      '/api/waf/resources?scope=REGIONAL': () => ({
        body: { resources: [{ ...restApiCandidate, webAcl }] },
      }),
      [`POST ${RESOURCES_ROUTE}`]: { status: 204 },
    });
    openPanel();
    await user.click(await screen.findByRole('button', { name: 'Add regional resources' }));
    const dialog = await screen.findByRole('dialog', { name: 'Select resources to protect' });
    await user.click(await within(dialog).findByRole('checkbox', { name: 'Select orders - dev' }));
    webAcl = protectedCandidate.webAcl;

    await user.click(within(dialog).getByRole('button', { name: 'Refresh resources' }));

    expect(
      await within(dialog).findByText(
        /orders - dev is protected by old\..+ the place of the other/,
      ),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Add' }));
    expect(await screen.findByText(/shop now protects/)).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'POST', RESOURCES_ROUTE)).toEqual([
      { resources: [{ arn: restApiCandidate.arn, webAclArn: webAcl?.arn }] },
    ]);
  });

  it('should disassociate the chosen resource after a question', async () => {
    const user = userEvent.setup();
    const fetchMock = mockApi({ ...routes, [`DELETE ${DISASSOCIATE_ROUTE}`]: { status: 204 } });
    openPanel();

    expect(await screen.findByRole('button', { name: 'Disassociate' })).toBeDisabled();
    await user.click(screen.getByRole('radio', { name: /shop-lb/ }));
    await user.click(screen.getByRole('button', { name: 'Disassociate' }));
    const dialog = await screen.findByRole('dialog', { name: 'Disassociate resource' });
    await user.click(within(dialog).getByRole('button', { name: 'Disassociate' }));

    expect(await screen.findByText('shop no longer protects shop-lb.')).toBeInTheDocument();
    expect(getRequestBodies(fetchMock, 'DELETE', DISASSOCIATE_ROUTE)).toHaveLength(1);
  });

  it('should offer the body size limit of distributions, from 16 KB on', async () => {
    const user = userEvent.setup();
    const { arn, name, type } = distributionCandidate;
    mockApi({
      ...routes,
      [`GET ${RESOURCES_ROUTE}`]: { body: { resources: [{ arn, name, type }] } },
    });
    openPanel();

    expect(await screen.findByRole('radio', { name: /^site/ })).toBeEnabled();
    await user.click(
      screen.getByRole('button', {
        name: 'Edit body size limit for Amazon CloudFront distribution',
      }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Edit body size limit' });
    await user.click(within(dialog).getByRole('button', { name: /Default \(16 KB\)/ }));

    expect(await screen.findByRole('option', { name: '16 KB' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: '8 KB' })).not.toBeInTheDocument();
  });

  it('should say why a deleted resource stays', async () => {
    mockApi({
      ...routes,
      [`GET ${RESOURCES_ROUTE}`]: {
        body: { resources: [{ ...protectedLoadBalancer, name: null }] },
      },
    });

    openPanel();

    expect(await screen.findByText(/refuses to remove it/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /loadbalancer/ })).toBeDisabled();
  });

  it('should save only the body size limit of the chosen type, also after a change', async () => {
    const user = userEvent.setup();
    let isChanged = false;
    const fetchMock = mockApi({
      ...routes,
      [`GET ${WEB_ACL_ROUTE}`]: () => ({
        body: {
          webAcl: {
            ...webAclDetail,
            document: {
              ...webAclDetail.document,
              ...(isChanged && {
                AssociationConfig: {
                  RequestBody: {
                    APPLICATION_LOAD_BALANCER: { DefaultSizeInspectionLimit: 'KB_16' },
                  },
                },
              }),
            },
          },
        },
      }),
      [`PATCH ${WEB_ACL_ROUTE}`]: () => {
        if (isChanged) return { status: 204 };
        isChanged = true;
        return { status: 409, body: errorBody('ChangedSinceOpened', 'It changed') };
      },
    });
    openPanel();

    await user.click(await screen.findByRole('button', { name: /^Edit body size limit for/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Edit body size limit' });
    await user.click(within(dialog).getByRole('button', { name: /Application Load Balancer/ }));
    await user.click(await screen.findByRole('option', { name: '64 KB' }));
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    expect(await within(dialog).findByText(/stored now: 16 KB/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));

    await screen.findByText(/The body size limit for .* was saved/);
    expect(getRequestBodies(fetchMock, 'PATCH', WEB_ACL_ROUTE)).toEqual([
      {
        settings: { bodySizeLimits: { APPLICATION_LOAD_BALANCER: 'KB_64' } },
        loaded: { bodySizeLimits: { APPLICATION_LOAD_BALANCER: null } },
      },
      {
        settings: { bodySizeLimits: { APPLICATION_LOAD_BALANCER: 'KB_64' } },
        loaded: { bodySizeLimits: { APPLICATION_LOAD_BALANCER: 'KB_16' } },
      },
    ]);
  });
});
