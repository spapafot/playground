import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { ServiceDefinition } from '../types';
import { WAF_BASE_PATH, wafPaths } from './waf-paths';

const WebAclsPage = lazy(async () => ({
  default: (await import('./list/WebAclsPage')).WebAclsPage,
}));

const LIST_TITLE = 'Protection packs (web ACLs)';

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
  navItems: [{ type: 'link', text: LIST_TITLE, href: wafPaths.webAcls }],
  routes: [
    {
      path: wafPaths.webAcls,
      component: WebAclsPage,
      pageTitle: () => LIST_TITLE,
      breadcrumbs: () => [{ text: LIST_TITLE, href: wafPaths.webAcls }],
    },
  ],
};
