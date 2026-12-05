import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { bedrockPaths } from '../bedrock-paths';
import { bedrockPageRoute } from '../bedrock-route-helpers';
import {
  CustomizationJobBreadcrumbs,
  CustomModelBreadcrumbs,
} from './components/CustomizationBreadcrumbs';
import { arnLastSegment } from './customization-format';
import { customizationPaths } from './customization-paths';

const CustomModelsPage = lazy(async () => ({
  default: (await import('./custom-models/CustomModelsPage')).CustomModelsPage,
}));
const CreateFineTuningJobPage = lazy(async () => ({
  default: (await import('./custom-models/CreateFineTuningJobPage')).CreateFineTuningJobPage,
}));
const CustomModelDetailPage = lazy(async () => ({
  default: (await import('./custom-models/CustomModelDetailPage')).CustomModelDetailPage,
}));
const CustomizationJobDetailPage = lazy(async () => ({
  default: (await import('./custom-models/CustomizationJobDetailPage')).CustomizationJobDetailPage,
}));
const SettingsPage = lazy(async () => ({
  default: (await import('./settings/SettingsPage')).SettingsPage,
}));

const CUSTOM_MODELS_TITLE = 'Custom models';
const CREATE_JOB_TITLE = 'Create fine-tuning job';
const MODELS_CRUMB: Breadcrumb = { text: CUSTOM_MODELS_TITLE, href: bedrockPaths.customModels };
const JOBS_CRUMB: Breadcrumb = {
  text: CUSTOM_MODELS_TITLE,
  href: customizationPaths.customModels('jobs'),
};

function modelArn(params: RouteParams): string {
  return params.modelArn ?? '';
}

function jobArn(params: RouteParams): string {
  return params.jobArn ?? '';
}

/**
 * Custom models (models and jobs) and Settings. Detail pages show the ARN's last segment until
 * the resource has loaded; the crumb then names it. The form's static path comes first.
 */
export const customizationRoutes: ServiceRoute[] = [
  bedrockPageRoute({
    path: bedrockPaths.customModels,
    component: CustomModelsPage,
    title: CUSTOM_MODELS_TITLE,
  }),
  {
    path: customizationPaths.createFineTuningJob,
    component: CreateFineTuningJobPage,
    pageTitle: () => CREATE_JOB_TITLE,
    breadcrumbs: () => [
      MODELS_CRUMB,
      { text: CREATE_JOB_TITLE, href: customizationPaths.createFineTuningJob },
    ],
    closesNavigation: true,
  },
  {
    path: customizationPaths.modelPattern,
    component: CustomModelDetailPage,
    pageTitle: (params) => arnLastSegment(modelArn(params)),
    breadcrumbs: (params) => [
      MODELS_CRUMB,
      { text: arnLastSegment(modelArn(params)), href: customizationPaths.model(modelArn(params)) },
    ],
    breadcrumbGroup: CustomModelBreadcrumbs,
  },
  {
    path: customizationPaths.jobPattern,
    component: CustomizationJobDetailPage,
    pageTitle: (params) => arnLastSegment(jobArn(params)),
    breadcrumbs: (params) => [
      JOBS_CRUMB,
      { text: arnLastSegment(jobArn(params)), href: customizationPaths.job(jobArn(params)) },
    ],
    breadcrumbGroup: CustomizationJobBreadcrumbs,
  },
  bedrockPageRoute({ path: bedrockPaths.settings, component: SettingsPage, title: 'Settings' }),
];
