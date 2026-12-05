import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { poolSectionRoute, poolSubRoute, routePoolId } from '../cognito-route-helpers';
import { usersGroupsPaths } from './users-groups-paths';

const UsersPage = lazy(async () => ({
  default: (await import('./users/UsersPage')).UsersPage,
}));
const CreateUserPage = lazy(async () => ({
  default: (await import('./users/CreateUserPage')).CreateUserPage,
}));
const UserDetailPage = lazy(async () => ({
  default: (await import('./users/UserDetailPage')).UserDetailPage,
}));
const EditUserAttributesPage = lazy(async () => ({
  default: (await import('./users/EditUserAttributesPage')).EditUserAttributesPage,
}));
const CreateImportJobPage = lazy(async () => ({
  default: (await import('./import-jobs/CreateImportJobPage')).CreateImportJobPage,
}));
const GroupsPage = lazy(async () => ({
  default: (await import('./groups/GroupsPage')).GroupsPage,
}));
const CreateGroupPage = lazy(async () => ({
  default: (await import('./groups/CreateGroupPage')).CreateGroupPage,
}));
const GroupDetailPage = lazy(async () => ({
  default: (await import('./groups/GroupDetailPage')).GroupDetailPage,
}));
const EditGroupPage = lazy(async () => ({
  default: (await import('./groups/EditGroupPage')).EditGroupPage,
}));

const USERS_TEXT = 'Users';
const GROUPS_TEXT = 'Groups';

function userNameOf(params: RouteParams): string {
  return params.userName ?? '';
}

function groupNameOf(params: RouteParams): string {
  return params.groupName ?? '';
}

function userCrumb(params: RouteParams): Breadcrumb {
  return {
    text: userNameOf(params),
    href: usersGroupsPaths.user(routePoolId(params), userNameOf(params)),
  };
}

function groupCrumb(params: RouteParams): Breadcrumb {
  return {
    text: groupNameOf(params),
    href: usersGroupsPaths.group(routePoolId(params), groupNameOf(params)),
  };
}

/** Users, user import jobs and groups. Details pages sit under "details/", after "create". */
export const usersGroupsRoutes: ServiceRoute[] = [
  poolSectionRoute('users', USERS_TEXT, UsersPage),
  poolSubRoute({
    path: usersGroupsPaths.createUserPattern,
    section: 'users',
    sectionText: USERS_TEXT,
    component: CreateUserPage,
    pageTitle: () => 'Create user',
    crumbs: (params) => [
      { text: 'Create user', href: usersGroupsPaths.createUser(routePoolId(params)) },
    ],
    closesNavigation: true,
  }),
  poolSubRoute({
    path: usersGroupsPaths.createImportJobPattern,
    section: 'users',
    sectionText: USERS_TEXT,
    component: CreateImportJobPage,
    pageTitle: () => 'Create import job',
    crumbs: (params) => [
      { text: 'Create import job', href: usersGroupsPaths.createImportJob(routePoolId(params)) },
    ],
    closesNavigation: true,
  }),
  poolSubRoute({
    path: usersGroupsPaths.userPattern,
    section: 'users',
    sectionText: USERS_TEXT,
    component: UserDetailPage,
    pageTitle: userNameOf,
    crumbs: (params) => [userCrumb(params)],
  }),
  poolSubRoute({
    path: usersGroupsPaths.editUserAttributesPattern,
    section: 'users',
    sectionText: USERS_TEXT,
    component: EditUserAttributesPage,
    pageTitle: () => 'Edit user attributes',
    crumbs: (params) => [
      userCrumb(params),
      {
        text: 'Edit user attributes',
        href: usersGroupsPaths.editUserAttributes(routePoolId(params), userNameOf(params)),
      },
    ],
    closesNavigation: true,
  }),
  poolSectionRoute('groups', GROUPS_TEXT, GroupsPage),
  poolSubRoute({
    path: usersGroupsPaths.createGroupPattern,
    section: 'groups',
    sectionText: GROUPS_TEXT,
    component: CreateGroupPage,
    pageTitle: () => 'Create group',
    crumbs: (params) => [
      { text: 'Create group', href: usersGroupsPaths.createGroup(routePoolId(params)) },
    ],
    closesNavigation: true,
  }),
  poolSubRoute({
    path: usersGroupsPaths.groupPattern,
    section: 'groups',
    sectionText: GROUPS_TEXT,
    component: GroupDetailPage,
    pageTitle: groupNameOf,
    crumbs: (params) => [groupCrumb(params)],
  }),
  poolSubRoute({
    path: usersGroupsPaths.editGroupPattern,
    section: 'groups',
    sectionText: GROUPS_TEXT,
    component: EditGroupPage,
    pageTitle: () => 'Edit group',
    crumbs: (params) => [
      groupCrumb(params),
      {
        text: 'Edit group',
        href: usersGroupsPaths.editGroup(routePoolId(params), groupNameOf(params)),
      },
    ],
    closesNavigation: true,
  }),
];
