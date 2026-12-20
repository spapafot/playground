import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import {
  ACCESS_ANALYZER_ROUTES,
  ANALYZER_SETTINGS_TITLE,
  RESOURCE_ANALYSIS_TITLE,
} from './access-analyzer/access-analyzer-routes';
import {
  ACCOUNT_SETTINGS_ROUTES,
  ACCOUNT_SETTINGS_TITLE,
} from './account-settings/account-settings-routes';
import {
  CREDENTIAL_REPORT_ROUTES,
  CREDENTIAL_REPORT_TITLE,
} from './credential-report/credential-report-routes';
import { policyNameFromArn } from './iam-names';
import {
  IDENTITY_PROVIDER_ROUTES,
  IDENTITY_PROVIDERS_TITLE,
} from './identity-providers/identity-providers-routes';
import { IAM_BASE_PATH, iamPaths } from './iam-paths';
import {
  POLICY_SIMULATOR_ROUTES,
  POLICY_SIMULATOR_TITLE,
} from './policy-simulator/policy-simulator-routes';
import { IamSearchSlot } from './search/IamSearchSlot';

const IamDashboardPage = lazy(async () => ({
  default: (await import('./dashboard/IamDashboardPage')).IamDashboardPage,
}));
const RoleListPage = lazy(async () => ({
  default: (await import('./roles/RoleListPage')).RoleListPage,
}));
const CreateRolePage = lazy(async () => ({
  default: (await import('./role-wizard/CreateRolePage')).CreateRolePage,
}));
const RoleDetailPage = lazy(async () => ({
  default: (await import('./roles/RoleDetailPage')).RoleDetailPage,
}));
const EditTrustPolicyPage = lazy(async () => ({
  default: (await import('./roles/EditTrustPolicyPage')).EditTrustPolicyPage,
}));
const AttachRolePoliciesPage = lazy(async () => ({
  default: (await import('./components/AttachPoliciesPage')).AttachRolePoliciesPage,
}));
const CreateRoleInlinePolicyPage = lazy(async () => ({
  default: (await import('./inline-policies/CreateInlinePolicyPage')).CreateRoleInlinePolicyPage,
}));
const CreateUserInlinePolicyPage = lazy(async () => ({
  default: (await import('./inline-policies/CreateInlinePolicyPage')).CreateUserInlinePolicyPage,
}));
const CreateGroupInlinePolicyPage = lazy(async () => ({
  default: (await import('./inline-policies/CreateInlinePolicyPage')).CreateGroupInlinePolicyPage,
}));
const AssignMfaDevicePage = lazy(async () => ({
  default: (await import('./user-credentials/AssignMfaDevicePage')).AssignMfaDevicePage,
}));
const SetRoleBoundaryPage = lazy(async () => ({
  default: (await import('./permissions-boundary/SetPermissionsBoundaryPage')).SetRoleBoundaryPage,
}));
const SetUserBoundaryPage = lazy(async () => ({
  default: (await import('./permissions-boundary/SetPermissionsBoundaryPage')).SetUserBoundaryPage,
}));
const PolicyListPage = lazy(async () => ({
  default: (await import('./policies/PolicyListPage')).PolicyListPage,
}));
const CreatePolicyPage = lazy(async () => ({
  default: (await import('./policy-form/CreatePolicyPage')).CreatePolicyPage,
}));
const PolicyDetailPage = lazy(async () => ({
  default: (await import('./policies/PolicyDetailPage')).PolicyDetailPage,
}));
const EditPolicyPage = lazy(async () => ({
  default: (await import('./policy-form/EditPolicyPage')).EditPolicyPage,
}));
const UserListPage = lazy(async () => ({
  default: (await import('./users/UserListPage')).UserListPage,
}));
const CreateUserPage = lazy(async () => ({
  default: (await import('./user-wizard/CreateUserPage')).CreateUserPage,
}));
const UserDetailPage = lazy(async () => ({
  default: (await import('./users/UserDetailPage')).UserDetailPage,
}));
const CreateAccessKeyPage = lazy(async () => ({
  default: (await import('./access-keys/CreateAccessKeyPage')).CreateAccessKeyPage,
}));
const AddUserToGroupsPage = lazy(async () => ({
  default: (await import('./users/AddUserToGroupsPage')).AddUserToGroupsPage,
}));
const AttachUserPoliciesPage = lazy(async () => ({
  default: (await import('./components/AttachPoliciesPage')).AttachUserPoliciesPage,
}));
const GroupListPage = lazy(async () => ({
  default: (await import('./groups/GroupListPage')).GroupListPage,
}));
const CreateGroupPage = lazy(async () => ({
  default: (await import('./groups/CreateGroupPage')).CreateGroupPage,
}));
const GroupDetailPage = lazy(async () => ({
  default: (await import('./groups/GroupDetailPage')).GroupDetailPage,
}));
const AddGroupUsersPage = lazy(async () => ({
  default: (await import('./groups/AddGroupUsersPage')).AddGroupUsersPage,
}));
const AttachGroupPoliciesPage = lazy(async () => ({
  default: (await import('./components/AttachPoliciesPage')).AttachGroupPoliciesPage,
}));

const DASHBOARD_TITLE = 'Dashboard';
const ROLES_TITLE = 'Roles';
const POLICIES_TITLE = 'Policies';
const USERS_TITLE = 'IAM users';
const GROUPS_TITLE = 'IAM user groups';
const SET_BOUNDARY_TITLE = 'Set permissions boundary';
const CREATE_INLINE_POLICY_TITLE = 'Create inline policy';
const ASSIGN_MFA_TITLE = 'Assign MFA device';
const ATTACH_POLICIES_TITLE = 'Attach policies';

const DASHBOARD_BREADCRUMB: Breadcrumb = { text: DASHBOARD_TITLE, href: iamPaths.dashboard };
const ROLES_BREADCRUMB: Breadcrumb = { text: ROLES_TITLE, href: iamPaths.roles };
const POLICIES_BREADCRUMB: Breadcrumb = { text: POLICIES_TITLE, href: iamPaths.policies };
const USERS_BREADCRUMB: Breadcrumb = { text: USERS_TITLE, href: iamPaths.users };
const GROUPS_BREADCRUMB: Breadcrumb = { text: GROUPS_TITLE, href: iamPaths.groups };

function routeName(params: RouteParams): string {
  return params.name ?? '';
}

function routePolicyArn(params: RouteParams): string {
  return params.arn ?? '';
}

function roleBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const roleName = routeName(params);
  return [ROLES_BREADCRUMB, { text: roleName, href: iamPaths.role(roleName) }];
}

function policyBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const policyArn = routePolicyArn(params);
  return [
    POLICIES_BREADCRUMB,
    { text: policyNameFromArn(policyArn), href: iamPaths.policy(policyArn) },
  ];
}

function userBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const userName = routeName(params);
  return [USERS_BREADCRUMB, { text: userName, href: iamPaths.user(userName) }];
}

function groupBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const groupName = routeName(params);
  return [GROUPS_BREADCRUMB, { text: groupName, href: iamPaths.group(groupName) }];
}

/** IAM is global in the console ("... | IAM | Global"); the shell always ends titles in the region. */
export const iamService: ServiceDefinition = {
  id: 'iam',
  name: 'IAM',
  fullName: 'IAM',
  navigationTitle: 'Identity and Access Management (IAM)',
  documentTitleName: 'IAM',
  description: 'Manage access to AWS resources',
  category: 'Security, Identity, & Compliance',
  icon: SERVICE_ICONS.iam,
  basePath: IAM_BASE_PATH,
  homePath: iamPaths.dashboard,
  navigationItemsControl: IamSearchSlot,
  navItems: [
    { type: 'link', text: DASHBOARD_TITLE, href: iamPaths.dashboard },
    {
      type: 'section',
      text: 'Access Management',
      defaultExpanded: true,
      items: [
        { type: 'link', text: ROLES_TITLE, href: iamPaths.roles },
        { type: 'link', text: POLICIES_TITLE, href: iamPaths.policies },
        { type: 'link', text: USERS_TITLE, href: iamPaths.users },
        { type: 'link', text: GROUPS_TITLE, href: iamPaths.groups },
        { type: 'link', text: IDENTITY_PROVIDERS_TITLE, href: iamPaths.identityProviders },
        { type: 'link', text: ACCOUNT_SETTINGS_TITLE, href: iamPaths.accountSettings },
      ],
    },
    {
      type: 'section',
      text: 'Access reports',
      defaultExpanded: true,
      items: [
        {
          type: 'expandable-link-group',
          text: 'Access Analyzer',
          href: iamPaths.resourceAnalysis,
          items: [
            { type: 'link', text: RESOURCE_ANALYSIS_TITLE, href: iamPaths.resourceAnalysis },
            { type: 'link', text: ANALYZER_SETTINGS_TITLE, href: iamPaths.analyzers },
          ],
        },
        { type: 'link', text: POLICY_SIMULATOR_TITLE, href: iamPaths.policySimulator },
        { type: 'link', text: CREDENTIAL_REPORT_TITLE, href: iamPaths.credentialReport },
      ],
    },
  ],
  routes: [
    {
      path: iamPaths.dashboard,
      component: IamDashboardPage,
      pageTitle: () => DASHBOARD_TITLE,
      breadcrumbs: () => [DASHBOARD_BREADCRUMB],
    },
    {
      path: iamPaths.roles,
      component: RoleListPage,
      pageTitle: () => ROLES_TITLE,
      breadcrumbs: () => [ROLES_BREADCRUMB],
    },
    {
      path: iamPaths.createRole,
      component: CreateRolePage,
      pageTitle: () => 'Create role',
      breadcrumbs: () => [ROLES_BREADCRUMB, { text: 'Create role', href: iamPaths.createRole }],
      closesNavigation: true,
    },
    {
      path: iamPaths.rolePattern,
      component: RoleDetailPage,
      pageTitle: routeName,
      breadcrumbs: roleBreadcrumbs,
    },
    {
      path: iamPaths.editTrustPolicyPattern,
      component: EditTrustPolicyPage,
      pageTitle: () => 'Edit trust policy',
      breadcrumbs: (params) => [
        ...roleBreadcrumbs(params),
        { text: 'Edit trust policy', href: iamPaths.editTrustPolicy(routeName(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: iamPaths.attachRolePoliciesPattern,
      component: AttachRolePoliciesPage,
      pageTitle: () => ATTACH_POLICIES_TITLE,
      breadcrumbs: (params) => [
        ...roleBreadcrumbs(params),
        { text: ATTACH_POLICIES_TITLE, href: iamPaths.attachPolicies('role', routeName(params)) },
      ],
    },
    {
      path: iamPaths.createRoleInlinePolicyPattern,
      component: CreateRoleInlinePolicyPage,
      pageTitle: () => CREATE_INLINE_POLICY_TITLE,
      breadcrumbs: (params) => [
        ...roleBreadcrumbs(params),
        {
          text: CREATE_INLINE_POLICY_TITLE,
          href: iamPaths.createInlinePolicy('role', routeName(params)),
        },
      ],
      closesNavigation: true,
    },
    {
      path: iamPaths.setRoleBoundaryPattern,
      component: SetRoleBoundaryPage,
      pageTitle: () => SET_BOUNDARY_TITLE,
      breadcrumbs: (params) => [
        ...roleBreadcrumbs(params),
        {
          text: SET_BOUNDARY_TITLE,
          href: iamPaths.setPermissionsBoundary('role', routeName(params)),
        },
      ],
      closesNavigation: true,
    },
    {
      path: iamPaths.policies,
      component: PolicyListPage,
      pageTitle: () => POLICIES_TITLE,
      breadcrumbs: () => [POLICIES_BREADCRUMB],
    },
    {
      path: iamPaths.createPolicy,
      component: CreatePolicyPage,
      pageTitle: () => 'Create policy',
      breadcrumbs: () => [
        POLICIES_BREADCRUMB,
        { text: 'Create policy', href: iamPaths.createPolicy },
      ],
      closesNavigation: true,
    },
    {
      path: iamPaths.policyPattern,
      component: PolicyDetailPage,
      pageTitle: (params) => policyNameFromArn(routePolicyArn(params)),
      breadcrumbs: policyBreadcrumbs,
    },
    {
      path: iamPaths.editPolicyPattern,
      component: EditPolicyPage,
      pageTitle: () => 'Edit policy',
      breadcrumbs: (params) => [
        ...policyBreadcrumbs(params),
        { text: 'Edit policy', href: iamPaths.editPolicy(routePolicyArn(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: iamPaths.users,
      component: UserListPage,
      pageTitle: () => USERS_TITLE,
      breadcrumbs: () => [USERS_BREADCRUMB],
    },
    {
      path: iamPaths.createUser,
      component: CreateUserPage,
      pageTitle: () => 'Create user',
      breadcrumbs: () => [USERS_BREADCRUMB, { text: 'Create user', href: iamPaths.createUser }],
      closesNavigation: true,
    },
    {
      path: iamPaths.userPattern,
      component: UserDetailPage,
      pageTitle: routeName,
      breadcrumbs: userBreadcrumbs,
    },
    {
      path: iamPaths.createAccessKeyPattern,
      component: CreateAccessKeyPage,
      pageTitle: () => 'Create access key',
      breadcrumbs: (params) => [
        ...userBreadcrumbs(params),
        { text: 'Create access key', href: iamPaths.createAccessKey(routeName(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: iamPaths.addUserToGroupsPattern,
      component: AddUserToGroupsPage,
      pageTitle: () => 'Add user to groups',
      breadcrumbs: (params) => [
        ...userBreadcrumbs(params),
        { text: 'Add user to groups', href: iamPaths.addUserToGroups(routeName(params)) },
      ],
    },
    {
      path: iamPaths.attachUserPoliciesPattern,
      component: AttachUserPoliciesPage,
      pageTitle: () => ATTACH_POLICIES_TITLE,
      breadcrumbs: (params) => [
        ...userBreadcrumbs(params),
        { text: ATTACH_POLICIES_TITLE, href: iamPaths.attachPolicies('user', routeName(params)) },
      ],
    },
    {
      path: iamPaths.createUserInlinePolicyPattern,
      component: CreateUserInlinePolicyPage,
      pageTitle: () => CREATE_INLINE_POLICY_TITLE,
      breadcrumbs: (params) => [
        ...userBreadcrumbs(params),
        {
          text: CREATE_INLINE_POLICY_TITLE,
          href: iamPaths.createInlinePolicy('user', routeName(params)),
        },
      ],
      closesNavigation: true,
    },
    {
      path: iamPaths.assignMfaDevicePattern,
      component: AssignMfaDevicePage,
      pageTitle: () => ASSIGN_MFA_TITLE,
      breadcrumbs: (params) => [
        ...userBreadcrumbs(params),
        { text: ASSIGN_MFA_TITLE, href: iamPaths.assignMfaDevice(routeName(params)) },
      ],
      closesNavigation: true,
    },
    {
      path: iamPaths.setUserBoundaryPattern,
      component: SetUserBoundaryPage,
      pageTitle: () => SET_BOUNDARY_TITLE,
      breadcrumbs: (params) => [
        ...userBreadcrumbs(params),
        {
          text: SET_BOUNDARY_TITLE,
          href: iamPaths.setPermissionsBoundary('user', routeName(params)),
        },
      ],
      closesNavigation: true,
    },
    {
      path: iamPaths.groups,
      component: GroupListPage,
      pageTitle: () => GROUPS_TITLE,
      breadcrumbs: () => [GROUPS_BREADCRUMB],
    },
    {
      path: iamPaths.createGroup,
      component: CreateGroupPage,
      pageTitle: () => 'Create user group',
      breadcrumbs: () => [
        GROUPS_BREADCRUMB,
        { text: 'Create user group', href: iamPaths.createGroup },
      ],
    },
    {
      path: iamPaths.groupPattern,
      component: GroupDetailPage,
      pageTitle: routeName,
      breadcrumbs: groupBreadcrumbs,
    },
    {
      path: iamPaths.addGroupUsersPattern,
      component: AddGroupUsersPage,
      pageTitle: () => 'Add users',
      breadcrumbs: (params) => [
        ...groupBreadcrumbs(params),
        { text: 'Add users', href: iamPaths.addGroupUsers(routeName(params)) },
      ],
    },
    {
      path: iamPaths.attachGroupPoliciesPattern,
      component: AttachGroupPoliciesPage,
      pageTitle: () => ATTACH_POLICIES_TITLE,
      breadcrumbs: (params) => [
        ...groupBreadcrumbs(params),
        {
          text: ATTACH_POLICIES_TITLE,
          href: iamPaths.attachPolicies('group', routeName(params)),
        },
      ],
    },
    {
      path: iamPaths.createGroupInlinePolicyPattern,
      component: CreateGroupInlinePolicyPage,
      pageTitle: () => CREATE_INLINE_POLICY_TITLE,
      breadcrumbs: (params) => [
        ...groupBreadcrumbs(params),
        {
          text: CREATE_INLINE_POLICY_TITLE,
          href: iamPaths.createInlinePolicy('group', routeName(params)),
        },
      ],
      closesNavigation: true,
    },
    ...IDENTITY_PROVIDER_ROUTES,
    ...ACCOUNT_SETTINGS_ROUTES,
    ...POLICY_SIMULATOR_ROUTES,
    ...CREDENTIAL_REPORT_ROUTES,
    ...ACCESS_ANALYZER_ROUTES,
  ],
};
