import { lazy } from 'react';

import type { RouteParams, ServiceRoute } from '../../types';
import { bedrockPaths } from '../bedrock-paths';
import { bedrockPageRoute } from '../bedrock-route-helpers';
import { catalogPaths } from './catalog-paths';
import { ModelBreadcrumbs } from './model-catalog/ModelBreadcrumbs';

const OverviewPage = lazy(async () => ({
  default: (await import('./overview/OverviewPage')).OverviewPage,
}));
const ModelCatalogPage = lazy(async () => ({
  default: (await import('./model-catalog/ModelCatalogPage')).ModelCatalogPage,
}));
const ModelDetailsPage = lazy(async () => ({
  default: (await import('./model-catalog/ModelDetailsPage')).ModelDetailsPage,
}));
const PlaygroundPage = lazy(async () => ({
  default: (await import('./playground/PlaygroundPage')).PlaygroundPage,
}));
const TokenizerPage = lazy(async () => ({
  default: (await import('./tokenizer/TokenizerPage')).TokenizerPage,
}));

const MODEL_CATALOG_TEXT = 'Model catalog';

function modelIdOf(params: RouteParams): string {
  return params.modelId ?? '';
}

export const catalogRoutes: ServiceRoute[] = [
  bedrockPageRoute({ path: bedrockPaths.overview, component: OverviewPage, title: 'Overview' }),
  // The console titles the catalog "Model Catalog"
  bedrockPageRoute({
    path: bedrockPaths.modelCatalog,
    component: ModelCatalogPage,
    title: 'Model Catalog',
    crumbText: MODEL_CATALOG_TEXT,
  }),
  {
    path: catalogPaths.modelDetailsPattern,
    component: ModelDetailsPage,
    pageTitle: (params) => `${modelIdOf(params)} | Model Catalog`,
    breadcrumbs: (params) => [
      { text: MODEL_CATALOG_TEXT, href: bedrockPaths.modelCatalog },
      { text: modelIdOf(params), href: catalogPaths.modelDetails(modelIdOf(params)) },
    ],
    breadcrumbGroup: ModelBreadcrumbs,
  },
  bedrockPageRoute({
    path: bedrockPaths.playground,
    component: PlaygroundPage,
    title: 'Playground',
  }),
  bedrockPageRoute({ path: bedrockPaths.tokenizer, component: TokenizerPage, title: 'Tokenizer' }),
];
