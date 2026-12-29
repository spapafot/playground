import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition, ServiceRoute } from '../types';
import { WEB_ACL_LIST_TITLE } from './waf-labels';
import {
  RULE_GROUP_PANELS,
  WAF_BASE_PATH,
  WAF_KEY_PATTERN,
  wafKeyFromParams,
  wafKeyText,
  wafPaths,
  WEB_ACL_PANELS,
} from './waf-paths';

const WebAclsPage = lazy(async () => ({
  default: (await import('./web-acls/WebAclsPage')).WebAclsPage,
}));
const CreateWebAclPage = lazy(async () => ({
  default: (await import('./web-acls/CreateWebAclPage')).CreateWebAclPage,
}));

const DashboardPage = lazy(async () => ({
  default: (await import('./dashboard/DashboardPage')).DashboardPage,
}));
const LoggingPage = lazy(async () => ({
  default: (await import('./logging/LoggingPage')).LoggingPage,
}));
const IpSetsPage = lazy(async () => ({
  default: (await import('./sets/ip-set-pages')).IpSetsPage,
}));
const CreateIpSetPage = lazy(async () => ({
  default: (await import('./sets/ip-set-pages')).CreateIpSetPage,
}));
const IpSetPage = lazy(async () => ({
  default: (await import('./sets/ip-set-pages')).IpSetPage,
}));
const EditIpSetPage = lazy(async () => ({
  default: (await import('./sets/ip-set-pages')).EditIpSetPage,
}));
const RegexPatternSetsPage = lazy(async () => ({
  default: (await import('./sets/regex-pattern-set-pages')).RegexPatternSetsPage,
}));
const CreateRegexPatternSetPage = lazy(async () => ({
  default: (await import('./sets/regex-pattern-set-pages')).CreateRegexPatternSetPage,
}));
const RegexPatternSetPage = lazy(async () => ({
  default: (await import('./sets/regex-pattern-set-pages')).RegexPatternSetPage,
}));
const EditRegexPatternSetPage = lazy(async () => ({
  default: (await import('./sets/regex-pattern-set-pages')).EditRegexPatternSetPage,
}));
const RuleGroupsPage = lazy(async () => ({
  default: (await import('./rule-groups/RuleGroupsPage')).RuleGroupsPage,
}));

const CREATE_WEB_ACL_TITLE = 'Create protection pack (web ACL)';

const webAclsCrumb: Breadcrumb = { text: WEB_ACL_LIST_TITLE, href: wafPaths.webAcls };
const ipSetsCrumb: Breadcrumb = { text: 'IP sets', href: wafPaths.ipSets };
const regexPatternSetsCrumb: Breadcrumb = {
  text: 'Regex pattern sets',
  href: wafPaths.regexPatternSets,
};
const ruleGroupsCrumb: Breadcrumb = { text: 'Rule groups', href: wafPaths.ruleGroups };

interface SetPages {
  listCrumb: Breadcrumb;
  /** In a sentence. */
  label: string;
  /** From the list to the edit page. */
  components: Record<'list' | 'create' | 'set' | 'edit', ServiceRoute['component']>;
}

/** The pages of IP sets and those of regex pattern sets have the same addresses. */
function setRoutes({ listCrumb, label, components }: SetPages): ServiceRoute[] {
  const createTitle = `Create ${label}`;
  const editTitle = `Edit ${label}`;
  const setPath = `${listCrumb.href}/${WAF_KEY_PATTERN}`;
  const setCrumbs = (params: RouteParams): Breadcrumb[] => {
    const key = wafKeyFromParams(params);
    return [listCrumb, { text: key.name, href: `${listCrumb.href}/${wafKeyText(key)}` }];
  };
  return [
    {
      path: listCrumb.href,
      component: components.list,
      pageTitle: () => listCrumb.text,
      breadcrumbs: () => [listCrumb],
    },
    {
      path: `${listCrumb.href}/create`,
      component: components.create,
      pageTitle: () => createTitle,
      breadcrumbs: () => [listCrumb, { text: createTitle, href: `${listCrumb.href}/create` }],
    },
    {
      path: setPath,
      component: components.set,
      pageTitle: ({ name }) => name ?? listCrumb.text,
      breadcrumbs: setCrumbs,
    },
    {
      path: `${setPath}/edit`,
      component: components.edit,
      pageTitle: () => editTitle,
      breadcrumbs: (params) => [
        ...setCrumbs(params),
        { text: editTitle, href: `${listCrumb.href}/${wafKeyText(wafKeyFromParams(params))}/edit` },
      ],
    },
  ];
}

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
      items: [
        { type: 'link', text: WEB_ACL_LIST_TITLE, href: wafPaths.webAcls },
        { type: 'link', text: ipSetsCrumb.text, href: ipSetsCrumb.href },
        { type: 'link', text: regexPatternSetsCrumb.text, href: regexPatternSetsCrumb.href },
        { type: 'link', text: ruleGroupsCrumb.text, href: ruleGroupsCrumb.href },
      ],
    },
  ],
  routes: [
    {
      path: wafPaths.webAcls,
      component: WebAclsPage,
      pageTitle: () => WEB_ACL_LIST_TITLE,
      // A web ACL has no page of its own: its panels are on the list
      breadcrumbs: (_params, searchParams) => {
        const address = WEB_ACL_PANELS.read(searchParams);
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
    {
      path: `${wafPaths.webAcls}/${WAF_KEY_PATTERN}/dashboard`,
      component: DashboardPage,
      pageTitle: () => 'Dashboard',
      breadcrumbs: (params) => {
        const key = wafKeyFromParams(params);
        return [
          webAclsCrumb,
          { text: key.name, href: wafPaths.webAcl(key) },
          { text: 'Dashboard', href: wafPaths.dashboard(key) },
        ];
      },
    },
    {
      path: `${wafPaths.webAcls}/${WAF_KEY_PATTERN}/logging`,
      component: LoggingPage,
      pageTitle: () => 'Configure logging',
      breadcrumbs: (params) => {
        const key = wafKeyFromParams(params);
        return [
          webAclsCrumb,
          { text: key.name, href: wafPaths.webAcl(key) },
          { text: 'Configure logging', href: wafPaths.logging(key) },
        ];
      },
    },
    ...setRoutes({
      listCrumb: ipSetsCrumb,
      label: 'IP set',
      components: {
        list: IpSetsPage,
        create: CreateIpSetPage,
        set: IpSetPage,
        edit: EditIpSetPage,
      },
    }),
    ...setRoutes({
      listCrumb: regexPatternSetsCrumb,
      label: 'regex pattern set',
      components: {
        list: RegexPatternSetsPage,
        create: CreateRegexPatternSetPage,
        set: RegexPatternSetPage,
        edit: EditRegexPatternSetPage,
      },
    }),
    {
      path: wafPaths.ruleGroups,
      component: RuleGroupsPage,
      pageTitle: () => ruleGroupsCrumb.text,
      // As for web ACLs: the panels are on the list
      breadcrumbs: (_params, searchParams) => {
        const address = RULE_GROUP_PANELS.read(searchParams);
        if (!address) return [ruleGroupsCrumb];
        return [ruleGroupsCrumb, { text: address.key.name, href: wafPaths.ruleGroup(address.key) }];
      },
    },
  ],
};
