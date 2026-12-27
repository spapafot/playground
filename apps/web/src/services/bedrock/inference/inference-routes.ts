import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { bedrockPaths } from '../bedrock-paths';
import { bedrockPageRoute } from '../bedrock-route-helpers';
import {
  JobBreadcrumbs,
  ProfileBreadcrumbs,
  RouterBreadcrumbs,
  ThroughputBreadcrumbs,
} from './components/InferenceBreadcrumbs';
import { arnResourceId } from './inference-format';
import { inferencePaths } from './inference-paths';

const InferenceProfilesPage = lazy(async () => ({
  default: (await import('./profiles/InferenceProfilesPage')).InferenceProfilesPage,
}));
const CreateInferenceProfilePage = lazy(async () => ({
  default: (await import('./profiles/CreateInferenceProfilePage')).CreateInferenceProfilePage,
}));
const InferenceProfileDetailPage = lazy(async () => ({
  default: (await import('./profiles/InferenceProfileDetailPage')).InferenceProfileDetailPage,
}));
const PromptRoutersPage = lazy(async () => ({
  default: (await import('./routers/PromptRoutersPage')).PromptRoutersPage,
}));
const ConfigurePromptRouterPage = lazy(async () => ({
  default: (await import('./routers/ConfigurePromptRouterPage')).ConfigurePromptRouterPage,
}));
const PromptRouterDetailPage = lazy(async () => ({
  default: (await import('./routers/PromptRouterDetailPage')).PromptRouterDetailPage,
}));
const BatchInferencePage = lazy(async () => ({
  default: (await import('./batch/BatchInferencePage')).BatchInferencePage,
}));
const CreateBatchInferenceJobPage = lazy(async () => ({
  default: (await import('./batch/CreateBatchInferenceJobPage')).CreateBatchInferenceJobPage,
}));
const BatchInferenceJobDetailPage = lazy(async () => ({
  default: (await import('./batch/BatchInferenceJobDetailPage')).BatchInferenceJobDetailPage,
}));
const ProvisionedThroughputPage = lazy(async () => ({
  default: (await import('./provisioned/ProvisionedThroughputPage')).ProvisionedThroughputPage,
}));
const PurchaseProvisionedThroughputPage = lazy(async () => ({
  default: (await import('./provisioned/PurchaseProvisionedThroughputPage'))
    .PurchaseProvisionedThroughputPage,
}));
const ProvisionedThroughputDetailPage = lazy(async () => ({
  default: (await import('./provisioned/ProvisionedThroughputDetailPage'))
    .ProvisionedThroughputDetailPage,
}));

const PROFILES_CRUMB: Breadcrumb = {
  text: 'Inference profiles',
  href: bedrockPaths.inferenceProfiles,
};
const ROUTERS_CRUMB: Breadcrumb = { text: 'Prompt Routers', href: bedrockPaths.promptRouters };
const BATCH_CRUMB: Breadcrumb = { text: 'Batch inference', href: bedrockPaths.batchInference };
const THROUGHPUT_CRUMB: Breadcrumb = {
  text: 'Provisioned Throughput',
  href: bedrockPaths.provisionedThroughput,
};

const CREATE_PROFILE_TITLE = 'Create application inference profile';
const CONFIGURE_ROUTER_TITLE = 'Configure prompt router';
const CREATE_JOB_TITLE = 'Create batch inference job';
const PURCHASE_THROUGHPUT_TITLE = 'Purchase Provisioned Throughput';

function profileId(params: RouteParams): string {
  return params.profileId ?? '';
}

function routerArn(params: RouteParams): string {
  return params.routerArn ?? '';
}

function jobId(params: RouteParams): string {
  return params.jobId ?? '';
}

function throughputArn(params: RouteParams): string {
  return params.throughputArn ?? '';
}

/** Form pages: one crumb after the list, the side navigation closed. */
function formRoute(options: {
  path: string;
  component: ServiceRoute['component'];
  title: string;
  listCrumb: Breadcrumb;
  crumbText: string;
}): ServiceRoute {
  return {
    path: options.path,
    component: options.component,
    pageTitle: () => options.title,
    breadcrumbs: () => [options.listCrumb, { text: options.crumbText, href: options.path }],
    closesNavigation: true,
  };
}

/**
 * Inference profiles, prompt routers, batch inference and Provisioned Throughput. The document title segments are the
 * console's ("Cross-region inference", "Prompt Routers", "Batch Inference"); static segments
 * come before the parameter routes.
 */
export const inferenceRoutes: ServiceRoute[] = [
  bedrockPageRoute({
    path: bedrockPaths.inferenceProfiles,
    component: InferenceProfilesPage,
    title: 'Cross-region inference',
    crumbText: PROFILES_CRUMB.text,
  }),
  formRoute({
    path: inferencePaths.createProfile,
    component: CreateInferenceProfilePage,
    title: CREATE_PROFILE_TITLE,
    listCrumb: PROFILES_CRUMB,
    crumbText: 'Create inference profile',
  }),
  {
    path: inferencePaths.profilePattern,
    component: InferenceProfileDetailPage,
    pageTitle: profileId,
    breadcrumbs: (params) => [
      PROFILES_CRUMB,
      { text: profileId(params), href: inferencePaths.profile(profileId(params)) },
    ],
    breadcrumbGroup: ProfileBreadcrumbs,
  },
  bedrockPageRoute({
    path: bedrockPaths.batchInference,
    component: BatchInferencePage,
    title: 'Batch Inference',
    crumbText: BATCH_CRUMB.text,
  }),
  formRoute({
    path: inferencePaths.createBatchJob,
    component: CreateBatchInferenceJobPage,
    title: CREATE_JOB_TITLE,
    listCrumb: BATCH_CRUMB,
    crumbText: CREATE_JOB_TITLE,
  }),
  {
    path: inferencePaths.batchJobPattern,
    component: BatchInferenceJobDetailPage,
    pageTitle: jobId,
    breadcrumbs: (params) => [
      BATCH_CRUMB,
      { text: jobId(params), href: inferencePaths.batchJob(jobId(params)) },
    ],
    breadcrumbGroup: JobBreadcrumbs,
  },
  bedrockPageRoute({
    path: bedrockPaths.provisionedThroughput,
    component: ProvisionedThroughputPage,
    title: 'Provisioned Throughput',
  }),
  formRoute({
    path: inferencePaths.purchaseThroughput,
    component: PurchaseProvisionedThroughputPage,
    title: PURCHASE_THROUGHPUT_TITLE,
    listCrumb: THROUGHPUT_CRUMB,
    crumbText: PURCHASE_THROUGHPUT_TITLE,
  }),
  {
    path: inferencePaths.throughputPattern,
    component: ProvisionedThroughputDetailPage,
    pageTitle: (params) => arnResourceId(throughputArn(params)),
    breadcrumbs: (params) => [
      THROUGHPUT_CRUMB,
      {
        text: arnResourceId(throughputArn(params)),
        href: inferencePaths.throughput(throughputArn(params)),
      },
    ],
    breadcrumbGroup: ThroughputBreadcrumbs,
  },
  bedrockPageRoute({
    path: bedrockPaths.promptRouters,
    component: PromptRoutersPage,
    title: 'Prompt Routers',
  }),
  formRoute({
    path: inferencePaths.createRouter,
    component: ConfigurePromptRouterPage,
    title: CONFIGURE_ROUTER_TITLE,
    listCrumb: ROUTERS_CRUMB,
    crumbText: CONFIGURE_ROUTER_TITLE,
  }),
  {
    path: inferencePaths.routerPattern,
    component: PromptRouterDetailPage,
    // "default-prompt-router/amazon.nova:1" reads "amazon.nova:1" until the name loads
    pageTitle: (params) => arnResourceId(routerArn(params)),
    breadcrumbs: (params) => [
      ROUTERS_CRUMB,
      { text: arnResourceId(routerArn(params)), href: inferencePaths.router(routerArn(params)) },
    ],
    breadcrumbGroup: RouterBreadcrumbs,
  },
];
