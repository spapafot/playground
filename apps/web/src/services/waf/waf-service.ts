import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, ServiceDefinition } from '../types';
import { WEB_ACL_LIST_TITLE } from './waf-labels';
import { readPanelQuery, WAF_BASE_PATH, wafPaths } from './waf-paths';

const WebAclsPage = lazy(async () => ({
  default: (await import('./web-acls/WebAclsPage')).WebAclsPage,
}));
const CreateWebAclPage = lazy(async () => ({
  default: (await import('./web-acls/CreateWebAclPage')).CreateWebAclPage,
}));

const CREATE_WEB_ACL_TITLE = 'Create protection pack (web ACL)';

const webAclsCrumb: Breadcrumb = { text: WEB_ACL_LIST_TITLE, href: wafPaths.webAcls };

export const wafService: ServiceDefinition = {
  id: 'waf',
  name: 'WAF & Shield',
  fullName: 'WAF & Shield',
  documentTitleName: 'WAF & Shield',
  description: 'Protect web applications and APIs with rules that allow, block or count requests',
  category: 'Security, Identity, & Compliance',
  icon: SERVICE_ICONS.waf,
  basePath: WAF_BASE_PATH,
  homePath: wafPaths.webAcls,
  navItems: [
    {
      type: 'section',
      text: 'AWS WAF',
      items: [{ type: 'link', text: WEB_ACL_LIST_TITLE, href: wafPaths.webAcls }],
    },
  ],
  routes: [
    {
      path: wafPaths.webAcls,
      component: WebAclsPage,
      pageTitle: () => WEB_ACL_LIST_TITLE,
      // A web ACL has no page of its own: its panels are on the list
      breadcrumbs: (_params, searchParams) => {
        const address = readPanelQuery('webAcl', searchParams);
        if (!address) return [webAclsCrumb];
        return [webAclsCrumb, { text: address.key.name, href: wafPaths.webAcl(address.key) }];
      },
    },
    {
      path: wafPaths.createWebAcl,
      component: CreateWebAclPage,
      pageTitle: () => CREATE_WEB_ACL_TITLE,
      breadcrumbs: () => [
        webAclsCrumb,
        { text: CREATE_WEB_ACL_TITLE, href: wafPaths.createWebAcl },
      ],
      closesNavigation: true,
    },
  ],
};
