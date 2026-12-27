import { lazy } from 'react';

import type { Breadcrumb, RouteParams, ServiceRoute } from '../../types';
import { bedrockPageRoute } from '../bedrock-route-helpers';
import { arnLastSegment } from './build-assess-format';
import { buildAssessPaths } from './build-assess-paths';
import {
  BlueprintBreadcrumbs,
  EvaluationBreadcrumbs,
  LibraryBreadcrumbs,
  ProjectBreadcrumbs,
} from './components/BuildAssessBreadcrumbs';

const DataAutomationOverviewPage = lazy(async () => ({
  default: (await import('./data-automation/DataAutomationOverviewPage'))
    .DataAutomationOverviewPage,
}));
const ProjectsPage = lazy(async () => ({
  default: (await import('./data-automation/ProjectsPage')).ProjectsPage,
}));
const CreateProjectPage = lazy(async () => ({
  default: (await import('./data-automation/CreateProjectPage')).CreateProjectPage,
}));
const ProjectDetailsPage = lazy(async () => ({
  default: (await import('./data-automation/ProjectDetailsPage')).ProjectDetailsPage,
}));
const EditProjectPage = lazy(async () => ({
  default: (await import('./data-automation/EditProjectPage')).EditProjectPage,
}));
const BlueprintsPage = lazy(async () => ({
  default: (await import('./data-automation/BlueprintsPage')).BlueprintsPage,
}));
const CreateBlueprintPage = lazy(async () => ({
  default: (await import('./data-automation/CreateBlueprintPage')).CreateBlueprintPage,
}));
const BlueprintDetailsPage = lazy(async () => ({
  default: (await import('./data-automation/BlueprintDetailsPage')).BlueprintDetailsPage,
}));
const EditBlueprintPage = lazy(async () => ({
  default: (await import('./data-automation/EditBlueprintPage')).EditBlueprintPage,
}));
const LibrariesPage = lazy(async () => ({
  default: (await import('./data-automation/libraries/LibrariesPage')).LibrariesPage,
}));
const CreateLibraryPage = lazy(async () => ({
  default: (await import('./data-automation/libraries/CreateLibraryPage')).CreateLibraryPage,
}));
const LibraryDetailsPage = lazy(async () => ({
  default: (await import('./data-automation/libraries/LibraryDetailsPage')).LibraryDetailsPage,
}));
const AddVocabularyPage = lazy(async () => ({
  default: (await import('./data-automation/libraries/AddVocabularyPage')).AddVocabularyPage,
}));
const EditVocabularyPage = lazy(async () => ({
  default: (await import('./data-automation/libraries/EditVocabularyPage')).EditVocabularyPage,
}));
const EvaluationsPage = lazy(async () => ({
  default: (await import('./evaluations/EvaluationsPage')).EvaluationsPage,
}));
const CreateProgrammaticEvaluationPage = lazy(async () => ({
  default: (await import('./evaluations/programmatic/CreateProgrammaticEvaluationPage'))
    .CreateProgrammaticEvaluationPage,
}));
const CreateJudgeEvaluationPage = lazy(async () => ({
  default: (await import('./evaluations/judge/CreateJudgeEvaluationPage'))
    .CreateJudgeEvaluationPage,
}));
const CreateRagEvaluationPage = lazy(async () => ({
  default: (await import('./evaluations/rag/CreateRagEvaluationPage')).CreateRagEvaluationPage,
}));
const CompareEvaluationsPage = lazy(async () => ({
  default: (await import('./evaluations/compare/CompareEvaluationsPage')).CompareEvaluationsPage,
}));
const EvaluationJobDetailsPage = lazy(async () => ({
  default: (await import('./evaluations/EvaluationJobDetailsPage')).EvaluationJobDetailsPage,
}));

const DATA_AUTOMATION_CRUMB: Breadcrumb = {
  text: 'Data Automation',
  href: buildAssessPaths.dataAutomation,
};
const PROJECTS_CRUMB: Breadcrumb = { text: 'Projects', href: buildAssessPaths.projects };
const BLUEPRINTS_CRUMB: Breadcrumb = {
  text: 'Custom output setup',
  href: buildAssessPaths.blueprints,
};
const LIBRARIES_CRUMB: Breadcrumb = { text: 'Libraries', href: buildAssessPaths.libraries };
const EVALUATIONS_CRUMB: Breadcrumb = { text: 'Evaluations', href: buildAssessPaths.evaluations };

function projectArnOf(params: RouteParams): string {
  return params.projectArn ?? '';
}

function blueprintArnOf(params: RouteParams): string {
  return params.blueprintArn ?? '';
}

function libraryArnOf(params: RouteParams): string {
  return params.libraryArn ?? '';
}

function jobArnOf(params: RouteParams): string {
  return params.jobArn ?? '';
}

/** "Data Automation" > "Projects" > the project (its id until the name loads). */
function projectCrumbs(params: RouteParams): Breadcrumb[] {
  const arn = projectArnOf(params);
  return [
    DATA_AUTOMATION_CRUMB,
    PROJECTS_CRUMB,
    { text: arnLastSegment(arn), href: buildAssessPaths.project(arn) },
  ];
}

function blueprintCrumbs(params: RouteParams): Breadcrumb[] {
  const arn = blueprintArnOf(params);
  return [
    DATA_AUTOMATION_CRUMB,
    BLUEPRINTS_CRUMB,
    { text: arnLastSegment(arn), href: buildAssessPaths.blueprint(arn) },
  ];
}

function libraryCrumbs(params: RouteParams): Breadcrumb[] {
  const arn = libraryArnOf(params);
  return [
    DATA_AUTOMATION_CRUMB,
    LIBRARIES_CRUMB,
    { text: arnLastSegment(arn), href: buildAssessPaths.library(arn) },
  ];
}

function evaluationCrumbs(params: RouteParams): Breadcrumb[] {
  const arn = jobArnOf(params);
  return [EVALUATIONS_CRUMB, { text: arnLastSegment(arn), href: buildAssessPaths.evaluation(arn) }];
}

/**
 * Data Automation (overview, projects, blueprints, libraries) and Evaluations. The document title segments
 * are the console's ("Data Automation overview", "Data Automation Projects", "Evaluation Jobs
 * List"); static segments come before the parameter routes.
 */
export const buildAssessRoutes: ServiceRoute[] = [
  bedrockPageRoute({
    path: buildAssessPaths.dataAutomation,
    component: DataAutomationOverviewPage,
    title: 'Data Automation overview',
    crumbText: DATA_AUTOMATION_CRUMB.text,
  }),
  {
    path: buildAssessPaths.projects,
    component: ProjectsPage,
    pageTitle: () => 'Data Automation Projects',
    breadcrumbs: () => [DATA_AUTOMATION_CRUMB, PROJECTS_CRUMB],
  },
  {
    path: buildAssessPaths.createProject,
    component: CreateProjectPage,
    pageTitle: () => 'Create project',
    breadcrumbs: () => [
      DATA_AUTOMATION_CRUMB,
      PROJECTS_CRUMB,
      { text: 'Create project', href: buildAssessPaths.createProject },
    ],
    closesNavigation: true,
  },
  {
    path: buildAssessPaths.projectPattern,
    component: ProjectDetailsPage,
    pageTitle: (params) => arnLastSegment(projectArnOf(params)),
    breadcrumbs: projectCrumbs,
    breadcrumbGroup: ProjectBreadcrumbs,
  },
  {
    path: buildAssessPaths.editProjectPattern,
    component: EditProjectPage,
    pageTitle: () => 'Edit project',
    breadcrumbs: (params) => [
      ...projectCrumbs(params),
      { text: 'Edit', href: buildAssessPaths.editProject(projectArnOf(params)) },
    ],
    breadcrumbGroup: ProjectBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: buildAssessPaths.blueprints,
    component: BlueprintsPage,
    pageTitle: () => 'Data Automation Blueprints',
    breadcrumbs: () => [DATA_AUTOMATION_CRUMB, BLUEPRINTS_CRUMB],
  },
  {
    path: buildAssessPaths.createBlueprint,
    component: CreateBlueprintPage,
    pageTitle: () => 'Create blueprint',
    breadcrumbs: () => [
      DATA_AUTOMATION_CRUMB,
      BLUEPRINTS_CRUMB,
      { text: 'Create blueprint', href: buildAssessPaths.createBlueprint },
    ],
    closesNavigation: true,
  },
  {
    path: buildAssessPaths.blueprintPattern,
    component: BlueprintDetailsPage,
    pageTitle: (params) => arnLastSegment(blueprintArnOf(params)),
    breadcrumbs: blueprintCrumbs,
    breadcrumbGroup: BlueprintBreadcrumbs,
  },
  {
    path: buildAssessPaths.editBlueprintPattern,
    component: EditBlueprintPage,
    pageTitle: () => 'Edit blueprint',
    breadcrumbs: (params) => [
      ...blueprintCrumbs(params),
      { text: 'Edit schema', href: buildAssessPaths.editBlueprint(blueprintArnOf(params)) },
    ],
    breadcrumbGroup: BlueprintBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: buildAssessPaths.libraries,
    component: LibrariesPage,
    pageTitle: () => 'Data Automation Libraries',
    breadcrumbs: () => [DATA_AUTOMATION_CRUMB, LIBRARIES_CRUMB],
  },
  {
    path: buildAssessPaths.createLibrary,
    component: CreateLibraryPage,
    pageTitle: () => 'Create library',
    breadcrumbs: () => [
      DATA_AUTOMATION_CRUMB,
      LIBRARIES_CRUMB,
      { text: 'Create library', href: buildAssessPaths.createLibrary },
    ],
    closesNavigation: true,
  },
  {
    path: buildAssessPaths.libraryPattern,
    component: LibraryDetailsPage,
    pageTitle: (params) => arnLastSegment(libraryArnOf(params)),
    breadcrumbs: libraryCrumbs,
    breadcrumbGroup: LibraryBreadcrumbs,
  },
  {
    path: buildAssessPaths.addVocabularyPattern,
    component: AddVocabularyPage,
    pageTitle: () => 'Add custom vocabulary list',
    breadcrumbs: (params) => [
      ...libraryCrumbs(params),
      {
        text: 'Add custom vocabulary list',
        href: buildAssessPaths.addVocabulary(libraryArnOf(params)),
      },
    ],
    breadcrumbGroup: LibraryBreadcrumbs,
    closesNavigation: true,
  },
  {
    path: buildAssessPaths.vocabularyPattern,
    component: EditVocabularyPage,
    pageTitle: ({ vocabularyId = '' }) => vocabularyId,
    breadcrumbs: (params) => [
      ...libraryCrumbs(params),
      {
        text: params.vocabularyId ?? '',
        href: buildAssessPaths.vocabulary(libraryArnOf(params), params.vocabularyId ?? ''),
      },
    ],
    breadcrumbGroup: LibraryBreadcrumbs,
    closesNavigation: true,
  },
  bedrockPageRoute({
    path: buildAssessPaths.evaluations,
    component: EvaluationsPage,
    title: 'Evaluation Jobs List',
    crumbText: EVALUATIONS_CRUMB.text,
  }),
  {
    path: buildAssessPaths.compareEvaluations,
    component: CompareEvaluationsPage,
    pageTitle: () => 'Compare evaluations',
    breadcrumbs: () => [
      EVALUATIONS_CRUMB,
      { text: 'Compare evaluations', href: buildAssessPaths.compareEvaluations },
    ],
  },
  {
    path: buildAssessPaths.createEvaluation,
    component: CreateProgrammaticEvaluationPage,
    pageTitle: () => 'Create automatic evaluation',
    breadcrumbs: () => [
      EVALUATIONS_CRUMB,
      { text: 'Create automatic evaluation', href: buildAssessPaths.createEvaluation },
    ],
    closesNavigation: true,
  },
  {
    path: buildAssessPaths.createJudgeEvaluation,
    component: CreateJudgeEvaluationPage,
    pageTitle: () => 'Create automatic evaluation using LLM as a judge',
    breadcrumbs: () => [
      EVALUATIONS_CRUMB,
      {
        text: 'Create automatic evaluation using LLM as a judge',
        href: buildAssessPaths.createJudgeEvaluation,
      },
    ],
    closesNavigation: true,
  },
  {
    path: buildAssessPaths.createRagEvaluation,
    component: CreateRagEvaluationPage,
    pageTitle: () => 'Create automatic RAG evaluation',
    breadcrumbs: () => [
      { text: 'Evaluations', href: buildAssessPaths.evaluationsTab('rag') },
      { text: 'Create automatic RAG evaluation', href: buildAssessPaths.createRagEvaluation },
    ],
    closesNavigation: true,
  },
  {
    path: buildAssessPaths.evaluationPattern,
    component: EvaluationJobDetailsPage,
    pageTitle: (params) => arnLastSegment(jobArnOf(params)),
    breadcrumbs: evaluationCrumbs,
    breadcrumbGroup: EvaluationBreadcrumbs,
  },
];
