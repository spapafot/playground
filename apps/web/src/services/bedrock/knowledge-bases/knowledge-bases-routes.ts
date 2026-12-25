import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { bedrockPageRoute } from '../bedrock-route-helpers';
import { KnowledgeBaseBreadcrumbs } from './KnowledgeBaseBreadcrumbs';
import { knowledgeBasesPaths } from './knowledge-bases-paths';

const KnowledgeBaseListPage = lazy(async () => ({
  default: (await import('./KnowledgeBaseListPage')).KnowledgeBaseListPage,
}));
const CreateManagedKnowledgeBasePage = lazy(async () => ({
  default: (await import('./CreateManagedKnowledgeBasePage')).CreateManagedKnowledgeBasePage,
}));
const CreateVectorKnowledgeBasePage = lazy(async () => ({
  default: (await import('./vector/CreateVectorKnowledgeBasePage')).CreateVectorKnowledgeBasePage,
}));
const KnowledgeBaseDetailsPage = lazy(async () => ({
  default: (await import('./KnowledgeBaseDetailsPage')).KnowledgeBaseDetailsPage,
}));
const EditKnowledgeBasePage = lazy(async () => ({
  default: (await import('./EditKnowledgeBasePage')).EditKnowledgeBasePage,
}));
const TestKnowledgeBasePage = lazy(async () => ({
  default: (await import('./retrieval-test/TestKnowledgeBasePage')).TestKnowledgeBasePage,
}));
const AddDataSourcePage = lazy(async () => ({
  default: (await import('./AddDataSourcePage')).AddDataSourcePage,
}));
const DataSourceDetailsPage = lazy(async () => ({
  default: (await import('./DataSourceDetailsPage')).DataSourceDetailsPage,
}));

// The console titles every Knowledge Base page "Knowledge Base"
const DOCUMENT_TITLE = 'Knowledge Base';
const LIST_TITLE = 'Knowledge Bases (KB)';
const CREATE_TITLE = 'Create Managed Knowledge Base (KB)';
const CREATE_VECTOR_TITLE = 'Create Knowledge Base (KB) with vector store';
const LIST_CRUMB: Breadcrumb = { text: LIST_TITLE, href: knowledgeBasesPaths.list };

function knowledgeBaseIdOf(params: RouteParams): string {
  return params.knowledgeBaseId ?? '';
}

/** "Knowledge Bases (KB)" > the KB (its id until KnowledgeBaseBreadcrumbs swaps in the name). */
function knowledgeBaseCrumbs(params: RouteParams): Breadcrumb[] {
  const knowledgeBaseId = knowledgeBaseIdOf(params);
  return [
    LIST_CRUMB,
    { text: knowledgeBaseId, href: knowledgeBasesPaths.knowledgeBase(knowledgeBaseId) },
  ];
}

/** Static segments come before the :knowledgeBaseId and :dataSourceId params. */
export const knowledgeBasesRoutes: ServiceRoute[] = [
  bedrockPageRoute({
    path: knowledgeBasesPaths.list,
    component: KnowledgeBaseListPage,
    title: DOCUMENT_TITLE,
    crumbText: LIST_TITLE,
  }),
  {
    path: knowledgeBasesPaths.createManaged,
    component: CreateManagedKnowledgeBasePage,
    pageTitle: () => CREATE_TITLE,
    breadcrumbs: () => [
      LIST_CRUMB,
      { text: CREATE_TITLE, href: knowledgeBasesPaths.createManaged },
    ],
    closesNavigation: true,
  },
  {
    path: knowledgeBasesPaths.createVector,
    component: CreateVectorKnowledgeBasePage,
    pageTitle: () => CREATE_VECTOR_TITLE,
    breadcrumbs: () => [
      LIST_CRUMB,
      { text: CREATE_VECTOR_TITLE, href: knowledgeBasesPaths.createVector },
    ],
  },
  {
    path: knowledgeBasesPaths.knowledgeBasePattern,
    component: KnowledgeBaseDetailsPage,
    pageTitle: (params) => `${knowledgeBaseIdOf(params)} | ${DOCUMENT_TITLE}`,
    breadcrumbs: knowledgeBaseCrumbs,
    breadcrumbGroup: KnowledgeBaseBreadcrumbs,
  },
  {
    path: knowledgeBasesPaths.editPattern,
    component: EditKnowledgeBasePage,
    pageTitle: (params) => `Edit | ${knowledgeBaseIdOf(params)} | ${DOCUMENT_TITLE}`,
    breadcrumbs: (params) => [
      ...knowledgeBaseCrumbs(params),
      { text: 'Edit', href: knowledgeBasesPaths.edit(knowledgeBaseIdOf(params)) },
    ],
    breadcrumbGroup: KnowledgeBaseBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: knowledgeBasesPaths.testPattern,
    component: TestKnowledgeBasePage,
    pageTitle: (params) => `Test | ${knowledgeBaseIdOf(params)} | ${DOCUMENT_TITLE}`,
    breadcrumbs: (params) => [
      ...knowledgeBaseCrumbs(params),
      { text: 'Test', href: knowledgeBasesPaths.test(knowledgeBaseIdOf(params)) },
    ],
    breadcrumbGroup: KnowledgeBaseBreadcrumbs,
  },
  {
    path: knowledgeBasesPaths.addDataSourcePattern,
    component: AddDataSourcePage,
    pageTitle: (params) => `Add data source | ${knowledgeBaseIdOf(params)} | ${DOCUMENT_TITLE}`,
    breadcrumbs: (params) => [
      ...knowledgeBaseCrumbs(params),
      {
        text: 'Add data source',
        href: knowledgeBasesPaths.addDataSource(knowledgeBaseIdOf(params)),
      },
    ],
    breadcrumbGroup: KnowledgeBaseBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: knowledgeBasesPaths.dataSourcePattern,
    component: DataSourceDetailsPage,
    pageTitle: (params) => `${params.dataSourceId ?? ''} | ${DOCUMENT_TITLE}`,
    breadcrumbs: (params) => [
      ...knowledgeBaseCrumbs(params),
      {
        text: params.dataSourceId ?? '',
        href: knowledgeBasesPaths.dataSource(knowledgeBaseIdOf(params), params.dataSourceId ?? ''),
      },
    ],
    breadcrumbGroup: KnowledgeBaseBreadcrumbs,
  },
];
