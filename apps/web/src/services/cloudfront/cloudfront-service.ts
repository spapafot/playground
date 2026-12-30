import { lazy } from 'react';

import { SERVICE_ICONS } from '../../components/service-icons';
import type { Breadcrumb, RouteParams, ServiceDefinition } from '../types';
import { CLOUDFRONT_BASE_PATH, cloudFrontPaths } from './cloudfront-paths';
import type { PolicyKind } from './cloudfront-types';
import { KeyGroupBreadcrumbs, PublicKeyBreadcrumbs } from './keys/KeyBreadcrumbs';
import { AccessControlBreadcrumbs } from './origin-access/AccessControlBreadcrumbs';
import { isPolicyKind, POLICY_KINDS } from './policies/policy-kinds';
import { PolicyBreadcrumbs } from './policies/PolicyBreadcrumbs';

const DistributionsPage = lazy(async () => ({
  default: (await import('./list/DistributionsPage')).DistributionsPage,
}));
const CreateDistributionPage = lazy(async () => ({
  default: (await import('./create/CreateDistributionPage')).CreateDistributionPage,
}));
const DistributionPage = lazy(async () => ({
  default: (await import('./distribution/DistributionPage')).DistributionPage,
}));
const EditSettingsPage = lazy(async () => ({
  default: (await import('./settings/EditSettingsPage')).EditSettingsPage,
}));
const EditProtectionsPage = lazy(async () => ({
  default: (await import('./security/EditProtectionsPage')).EditProtectionsPage,
}));
const EditGeoRestrictionPage = lazy(async () => ({
  default: (await import('./security/EditGeoRestrictionPage')).EditGeoRestrictionPage,
}));
const CreateLogDeliveryPage = lazy(async () => ({
  default: (await import('./logging/LogDeliveryFormPage')).CreateLogDeliveryPage,
}));
const EditLogDeliveryPage = lazy(async () => ({
  default: (await import('./logging/LogDeliveryFormPage')).EditLogDeliveryPage,
}));
const LegacyLoggingPage = lazy(async () => ({
  default: (await import('./logging/LegacyLoggingPage')).LegacyLoggingPage,
}));
const CreateOriginPage = lazy(async () => ({
  default: (await import('./origins/OriginFormPage')).CreateOriginPage,
}));
const EditOriginPage = lazy(async () => ({
  default: (await import('./origins/OriginFormPage')).EditOriginPage,
}));
const CreateOriginGroupPage = lazy(async () => ({
  default: (await import('./origins/OriginGroupFormPage')).CreateOriginGroupPage,
}));
const EditOriginGroupPage = lazy(async () => ({
  default: (await import('./origins/OriginGroupFormPage')).EditOriginGroupPage,
}));
const CreateBehaviorPage = lazy(async () => ({
  default: (await import('./behaviors/BehaviorFormPage')).CreateBehaviorPage,
}));
const EditBehaviorPage = lazy(async () => ({
  default: (await import('./behaviors/BehaviorFormPage')).EditBehaviorPage,
}));
const CreateErrorResponsePage = lazy(async () => ({
  default: (await import('./error-pages/ErrorResponseFormPage')).CreateErrorResponsePage,
}));
const EditErrorResponsePage = lazy(async () => ({
  default: (await import('./error-pages/ErrorResponseFormPage')).EditErrorResponsePage,
}));
const CreateInvalidationPage = lazy(async () => ({
  default: (await import('./invalidations/CreateInvalidationPage')).CreateInvalidationPage,
}));
const InvalidationPage = lazy(async () => ({
  default: (await import('./invalidations/InvalidationPage')).InvalidationPage,
}));
const PoliciesPage = lazy(async () => ({
  default: (await import('./policies/PoliciesPage')).PoliciesPage,
}));
const PolicyPage = lazy(async () => ({
  default: (await import('./policies/PolicyPage')).PolicyPage,
}));
const CreatePolicyPage = lazy(async () => ({
  default: (await import('./policies/PolicyFormPage')).CreatePolicyPage,
}));
const EditPolicyPage = lazy(async () => ({
  default: (await import('./policies/PolicyFormPage')).EditPolicyPage,
}));
const FunctionsPage = lazy(async () => ({
  default: (await import('./functions/FunctionsPage')).FunctionsPage,
}));
const CreateFunctionPage = lazy(async () => ({
  default: (await import('./functions/CreateFunctionPage')).CreateFunctionPage,
}));
const FunctionPage = lazy(async () => ({
  default: (await import('./functions/FunctionPage')).FunctionPage,
}));
const PublicKeysPage = lazy(async () => ({
  default: (await import('./keys/PublicKeysPage')).PublicKeysPage,
}));
const CreatePublicKeyPage = lazy(async () => ({
  default: (await import('./keys/CreatePublicKeyPage')).CreatePublicKeyPage,
}));
const PublicKeyPage = lazy(async () => ({
  default: (await import('./keys/PublicKeyPage')).PublicKeyPage,
}));
const KeyGroupsPage = lazy(async () => ({
  default: (await import('./keys/KeyGroupsPage')).KeyGroupsPage,
}));
const CreateKeyGroupPage = lazy(async () => ({
  default: (await import('./keys/KeyGroupFormPage')).CreateKeyGroupPage,
}));
const EditKeyGroupPage = lazy(async () => ({
  default: (await import('./keys/KeyGroupFormPage')).EditKeyGroupPage,
}));
const KeyGroupPage = lazy(async () => ({
  default: (await import('./keys/KeyGroupPage')).KeyGroupPage,
}));
const OriginAccessPage = lazy(async () => ({
  default: (await import('./origin-access/OriginAccessPage')).OriginAccessPage,
}));
const AccessControlPage = lazy(async () => ({
  default: (await import('./origin-access/AccessControlPage')).AccessControlPage,
}));

const DISTRIBUTIONS_TITLE = 'Distributions';
const POLICIES_TITLE = 'Policies';
const FUNCTIONS_TITLE = 'Functions';
const ORIGIN_ACCESS_TITLE = 'Origin access';
const PUBLIC_KEYS_TITLE = 'Public keys';
const CREATE_PUBLIC_KEY_TITLE = 'Create public key';
const KEY_GROUPS_TITLE = 'Key groups';
const CREATE_KEY_GROUP_TITLE = 'Create key group';
const CREATE_TITLE = 'Create distribution';
const CREATE_FUNCTION_TITLE = 'Create function';

const DISTRIBUTIONS_BREADCRUMB: Breadcrumb = {
  text: DISTRIBUTIONS_TITLE,
  href: cloudFrontPaths.distributions,
};
const FUNCTIONS_BREADCRUMB: Breadcrumb = {
  text: FUNCTIONS_TITLE,
  href: cloudFrontPaths.functions,
};
const PUBLIC_KEYS_BREADCRUMB: Breadcrumb = {
  text: PUBLIC_KEYS_TITLE,
  href: cloudFrontPaths.publicKeys,
};
const KEY_GROUPS_BREADCRUMB: Breadcrumb = {
  text: KEY_GROUPS_TITLE,
  href: cloudFrontPaths.keyGroups,
};
const ORIGIN_ACCESS_BREADCRUMB: Breadcrumb = {
  text: ORIGIN_ACCESS_TITLE,
  href: cloudFrontPaths.originAccess,
};
const DISTRIBUTION_PATTERN = `${cloudFrontPaths.distributions}/:distributionId`;
const POLICIES_PATTERN = `${cloudFrontPaths.allPolicies}/:policyKind`;

function distributionIdOf(params: RouteParams): string {
  return params.distributionId ?? '';
}

function distributionBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const id = distributionIdOf(params);
  return [DISTRIBUTIONS_BREADCRUMB, { text: id, href: cloudFrontPaths.distribution(id) }];
}

function policyKindOf({ policyKind }: RouteParams): PolicyKind {
  return isPolicyKind(policyKind) ? policyKind : 'cache';
}

/** An address with another word in place of the kind has the state "Page not found". */
function hasUnknownKind({ policyKind }: RouteParams): boolean {
  return policyKind !== undefined && !isPolicyKind(policyKind);
}

function policyNounOf(params: RouteParams): string {
  return hasUnknownKind(params) ? 'policy' : POLICY_KINDS[policyKindOf(params)].label;
}

function policiesBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const policies = { text: POLICIES_TITLE, href: cloudFrontPaths.policies() };
  if (hasUnknownKind(params)) return [policies];
  const kind = policyKindOf(params);
  return [policies, { text: POLICY_KINDS[kind].tab, href: cloudFrontPaths.policies(kind) }];
}

function policyBreadcrumbs(params: RouteParams): Breadcrumb[] {
  const { policyId = '' } = params;
  const href = cloudFrontPaths.policy(policyKindOf(params), policyId);
  return [...policiesBreadcrumbs(params), { text: policyId, href }];
}

function keyGroupBreadcrumbs({ keyGroupId = '' }: RouteParams): Breadcrumb[] {
  return [KEY_GROUPS_BREADCRUMB, { text: keyGroupId, href: cloudFrontPaths.keyGroup(keyGroupId) }];
}

/** A form for a distribution or for one of its parts. */
function formRoute(
  part: string,
  title: string,
  component: ServiceDefinition['routes'][number]['component'],
): ServiceDefinition['routes'][number] {
  return {
    path: `${DISTRIBUTION_PATTERN}/${part}`,
    component,
    pageTitle: () => title,
    breadcrumbs: (params) => [
      ...distributionBreadcrumbs(params),
      { text: title, href: `${cloudFrontPaths.distribution(distributionIdOf(params))}/${part}` },
    ],
    closesNavigation: true,
  };
}

export const cloudFrontService: ServiceDefinition = {
  id: 'cloudfront',
  name: 'CloudFront',
  fullName: 'CloudFront',
  documentTitleName: 'CloudFront',
  description:
    'Deliver content from a bucket, load balancer or API through a cache with its own address',
  category: 'Networking & Content Delivery',
  icon: SERVICE_ICONS.cloudfront,
  basePath: CLOUDFRONT_BASE_PATH,
  homePath: cloudFrontPaths.distributions,
  navItems: [
    { type: 'link', text: DISTRIBUTIONS_TITLE, href: cloudFrontPaths.distributions },
    { type: 'link', text: POLICIES_TITLE, href: cloudFrontPaths.allPolicies },
    { type: 'link', text: FUNCTIONS_TITLE, href: cloudFrontPaths.functions },
    {
      type: 'section',
      text: 'Security',
      items: [{ type: 'link', text: ORIGIN_ACCESS_TITLE, href: cloudFrontPaths.originAccess }],
    },
    {
      type: 'section',
      text: 'Key management',
      items: [
        { type: 'link', text: PUBLIC_KEYS_TITLE, href: cloudFrontPaths.publicKeys },
        { type: 'link', text: KEY_GROUPS_TITLE, href: cloudFrontPaths.keyGroups },
      ],
    },
  ],
  routes: [
    {
      path: cloudFrontPaths.distributions,
      component: DistributionsPage,
      pageTitle: () => DISTRIBUTIONS_TITLE,
      breadcrumbs: () => [DISTRIBUTIONS_BREADCRUMB],
    },
    {
      path: cloudFrontPaths.createDistribution,
      component: CreateDistributionPage,
      pageTitle: () => CREATE_TITLE,
      breadcrumbs: () => [
        DISTRIBUTIONS_BREADCRUMB,
        { text: CREATE_TITLE, href: cloudFrontPaths.createDistribution },
      ],
      closesNavigation: true,
    },
    {
      path: DISTRIBUTION_PATTERN,
      component: DistributionPage,
      pageTitle: distributionIdOf,
      breadcrumbs: distributionBreadcrumbs,
    },
    formRoute('edit', 'Edit settings', EditSettingsPage),
    formRoute('security/edit', 'Edit security protections', EditProtectionsPage),
    formRoute('restrictions/edit', 'Edit geographic restrictions', EditGeoRestrictionPage),
    formRoute('origins/create', 'Create origin', CreateOriginPage),
    formRoute('origins/edit', 'Edit origin', EditOriginPage),
    formRoute('origin-groups/create', 'Create origin group', CreateOriginGroupPage),
    formRoute('origin-groups/edit', 'Edit origin group', EditOriginGroupPage),
    formRoute('behaviors/create', 'Create behavior', CreateBehaviorPage),
    formRoute('behaviors/edit', 'Edit behavior', EditBehaviorPage),
    formRoute('errors/create', 'Create custom error response', CreateErrorResponsePage),
    formRoute('errors/:errorCode/edit', 'Edit custom error response', EditErrorResponsePage),
    formRoute('invalidations/create', 'Create invalidation', CreateInvalidationPage),
    formRoute('logging/create', 'Add Amazon S3 destination', CreateLogDeliveryPage),
    formRoute('logging/legacy', 'Amazon S3 (Legacy) destination', LegacyLoggingPage),
    formRoute('logging/:deliveryId/edit', 'Edit Amazon S3 destination', EditLogDeliveryPage),
    {
      path: `${DISTRIBUTION_PATTERN}/invalidations/:invalidationId`,
      component: InvalidationPage,
      pageTitle: (params) => params.invalidationId ?? '',
      breadcrumbs: (params) => {
        const [id, invalidationId] = [distributionIdOf(params), params.invalidationId ?? ''];
        return [
          ...distributionBreadcrumbs(params),
          { text: 'Invalidations', href: cloudFrontPaths.distribution(id, 'invalidations') },
          { text: invalidationId, href: cloudFrontPaths.invalidation(id, invalidationId) },
        ];
      },
    },
    {
      path: `${POLICIES_PATTERN}?`,
      component: PoliciesPage,
      pageTitle: () => POLICIES_TITLE,
      breadcrumbs: policiesBreadcrumbs,
      innerParams: ['policyKind'],
    },
    {
      path: `${POLICIES_PATTERN}/create`,
      component: CreatePolicyPage,
      pageTitle: (params) => `Create ${policyNounOf(params)}`,
      breadcrumbs: (params) => [
        ...policiesBreadcrumbs(params),
        {
          text: `Create ${policyNounOf(params)}`,
          href: cloudFrontPaths.createPolicy(policyKindOf(params)),
        },
      ],
      closesNavigation: true,
    },
    {
      path: `${POLICIES_PATTERN}/:policyId`,
      component: PolicyPage,
      pageTitle: (params) => params.policyId ?? '',
      breadcrumbs: policyBreadcrumbs,
      breadcrumbGroup: PolicyBreadcrumbs,
    },
    {
      path: `${POLICIES_PATTERN}/:policyId/edit`,
      component: EditPolicyPage,
      pageTitle: (params) => `Edit ${policyNounOf(params)}`,
      breadcrumbs: (params) => [
        ...policyBreadcrumbs(params),
        {
          text: 'Edit',
          href: cloudFrontPaths.editPolicy(policyKindOf(params), params.policyId ?? ''),
        },
      ],
      breadcrumbGroup: PolicyBreadcrumbs,
      closesNavigation: true,
    },
    {
      path: cloudFrontPaths.functions,
      component: FunctionsPage,
      pageTitle: () => FUNCTIONS_TITLE,
      breadcrumbs: () => [FUNCTIONS_BREADCRUMB],
    },
    {
      path: cloudFrontPaths.createFunction,
      component: CreateFunctionPage,
      pageTitle: () => CREATE_FUNCTION_TITLE,
      breadcrumbs: () => [
        FUNCTIONS_BREADCRUMB,
        { text: CREATE_FUNCTION_TITLE, href: cloudFrontPaths.createFunction },
      ],
      closesNavigation: true,
    },
    {
      path: `${cloudFrontPaths.functions}/details/:functionName`,
      component: FunctionPage,
      pageTitle: ({ functionName = '' }) => functionName,
      breadcrumbs: ({ functionName = '' }) => [
        FUNCTIONS_BREADCRUMB,
        { text: functionName, href: cloudFrontPaths.function(functionName) },
      ],
    },
    {
      path: cloudFrontPaths.originAccess,
      component: OriginAccessPage,
      pageTitle: () => ORIGIN_ACCESS_TITLE,
      breadcrumbs: () => [ORIGIN_ACCESS_BREADCRUMB],
    },
    {
      path: `${cloudFrontPaths.originAccess}/:accessControlId`,
      component: AccessControlPage,
      pageTitle: (params) => params.accessControlId ?? '',
      breadcrumbs: ({ accessControlId = '' }) => [
        ORIGIN_ACCESS_BREADCRUMB,
        { text: accessControlId, href: cloudFrontPaths.accessControl(accessControlId) },
      ],
      breadcrumbGroup: AccessControlBreadcrumbs,
    },
    {
      path: cloudFrontPaths.publicKeys,
      component: PublicKeysPage,
      pageTitle: () => PUBLIC_KEYS_TITLE,
      breadcrumbs: () => [PUBLIC_KEYS_BREADCRUMB],
    },
    {
      path: cloudFrontPaths.createPublicKey,
      component: CreatePublicKeyPage,
      pageTitle: () => CREATE_PUBLIC_KEY_TITLE,
      breadcrumbs: () => [
        PUBLIC_KEYS_BREADCRUMB,
        { text: CREATE_PUBLIC_KEY_TITLE, href: cloudFrontPaths.createPublicKey },
      ],
      closesNavigation: true,
    },
    {
      path: `${cloudFrontPaths.publicKeys}/:publicKeyId`,
      component: PublicKeyPage,
      pageTitle: ({ publicKeyId = '' }) => publicKeyId,
      breadcrumbs: ({ publicKeyId = '' }) => [
        PUBLIC_KEYS_BREADCRUMB,
        { text: publicKeyId, href: cloudFrontPaths.publicKey(publicKeyId) },
      ],
      breadcrumbGroup: PublicKeyBreadcrumbs,
    },
    {
      path: cloudFrontPaths.keyGroups,
      component: KeyGroupsPage,
      pageTitle: () => KEY_GROUPS_TITLE,
      breadcrumbs: () => [KEY_GROUPS_BREADCRUMB],
    },
    {
      path: cloudFrontPaths.createKeyGroup,
      component: CreateKeyGroupPage,
      pageTitle: () => CREATE_KEY_GROUP_TITLE,
      breadcrumbs: () => [
        KEY_GROUPS_BREADCRUMB,
        { text: CREATE_KEY_GROUP_TITLE, href: cloudFrontPaths.createKeyGroup },
      ],
      closesNavigation: true,
    },
    {
      path: `${cloudFrontPaths.keyGroups}/:keyGroupId`,
      component: KeyGroupPage,
      pageTitle: ({ keyGroupId = '' }) => keyGroupId,
      breadcrumbs: keyGroupBreadcrumbs,
      breadcrumbGroup: KeyGroupBreadcrumbs,
    },
    {
      path: `${cloudFrontPaths.keyGroups}/:keyGroupId/edit`,
      component: EditKeyGroupPage,
      pageTitle: () => 'Edit key group',
      breadcrumbs: (params) => [
        ...keyGroupBreadcrumbs(params),
        { text: 'Edit', href: cloudFrontPaths.editKeyGroup(params.keyGroupId ?? '') },
      ],
      breadcrumbGroup: KeyGroupBreadcrumbs,
      closesNavigation: true,
    },
  ],
};
