import { lazy, type ComponentType, type LazyExoticComponent } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { lambdaPaths } from '../lambda-paths';

const MicrovmImageListPage = lazy(async () => ({
  default: (await import('./MicrovmImageListPage')).MicrovmImageListPage,
}));
const CreateMicrovmImagePage = lazy(async () => ({
  default: (await import('./ImageFormPages')).CreateMicrovmImagePage,
}));
const UpdateMicrovmImagePage = lazy(async () => ({
  default: (await import('./ImageFormPages')).UpdateMicrovmImagePage,
}));
const MicrovmImageDetailPage = lazy(async () => ({
  default: (await import('./MicrovmImageDetailPage')).MicrovmImageDetailPage,
}));
const ImageVersionPage = lazy(async () => ({
  default: (await import('./ImageVersionPage')).ImageVersionPage,
}));
const MicrovmListPage = lazy(async () => ({
  default: (await import('./MicrovmListPage')).MicrovmListPage,
}));
const RunMicrovmPage = lazy(async () => ({
  default: (await import('./RunMicrovmPage')).RunMicrovmPage,
}));
const MicrovmDetailPage = lazy(async () => ({
  default: (await import('./MicrovmDetailPage')).MicrovmDetailPage,
}));

type Page = LazyExoticComponent<ComponentType>;

const IMAGES: Breadcrumb = { text: 'MicroVM images', href: lambdaPaths.microvmImages };
const MICROVMS: Breadcrumb = { text: 'MicroVMs', href: lambdaPaths.microvms };

function imageCrumb({ image = '' }: RouteParams): Breadcrumb {
  return { text: image, href: lambdaPaths.microvmImage(image) };
}

function route(
  path: string,
  component: Page,
  crumbs: (params: RouteParams) => Breadcrumb[],
  closesNavigation = false,
): ServiceRoute {
  return {
    path,
    component,
    pageTitle: (params) =>
      crumbs(params)
        .map((crumb) => crumb.text)
        .reverse()
        .join(' | '),
    breadcrumbs: crumbs,
    closesNavigation,
  };
}

export const MICROVM_ROUTES: ServiceRoute[] = [
  route(lambdaPaths.microvmImages, MicrovmImageListPage, () => [IMAGES]),
  route(
    lambdaPaths.createMicrovmImage,
    CreateMicrovmImagePage,
    () => [IMAGES, { text: 'Create image', href: lambdaPaths.createMicrovmImage }],
    true,
  ),
  route(lambdaPaths.microvmImagePattern, MicrovmImageDetailPage, (params) => [
    IMAGES,
    imageCrumb(params),
  ]),
  route(
    lambdaPaths.updateMicrovmImagePattern,
    UpdateMicrovmImagePage,
    (params) => [
      IMAGES,
      imageCrumb(params),
      { text: 'Update image', href: lambdaPaths.updateMicrovmImage(params.image ?? '') },
    ],
    true,
  ),
  route(lambdaPaths.microvmImageVersionPattern, ImageVersionPage, (params) => [
    IMAGES,
    imageCrumb(params),
    {
      text: `Version ${params.version ?? ''}`,
      href: lambdaPaths.microvmImageVersion(params.image ?? '', params.version ?? ''),
    },
  ]),
  route(lambdaPaths.microvms, MicrovmListPage, () => [MICROVMS]),
  route(
    lambdaPaths.runMicrovmPattern,
    RunMicrovmPage,
    () => [MICROVMS, { text: 'Run MicroVM', href: lambdaPaths.runMicrovm() }],
    true,
  ),
  route(lambdaPaths.microvmPattern, MicrovmDetailPage, ({ microvm = '' }) => [
    MICROVMS,
    { text: microvm, href: lambdaPaths.microvm(microvm) },
  ]),
];
