import { bedrockPaths, pathSegment, withTab } from '../bedrock-paths';
import type { BlueprintStage } from './build-assess-types';

const DATA_AUTOMATION = bedrockPaths.dataAutomation;
const EVALUATIONS = bedrockPaths.evaluations;

export const EVALUATIONS_TAB_IDS = ['models', 'rag'] as const;
export type EvaluationsTabId = (typeof EVALUATIONS_TAB_IDS)[number];

/** One per evaluation on the Compare page. */
const JOB_SEARCH_PARAM = 'job';

/** The query parameter Create project reads its preselected blueprints from. */
export const BLUEPRINTS_SEARCH_PARAM = 'blueprints';
const BLUEPRINT_LIST_SEPARATOR = ',';

/** Which stage of a blueprint a page shows. Without it, the stage that was changed last. */
export const STAGE_SEARCH_PARAM = 'stage';

function withStage(path: string, stage: BlueprintStage | undefined): string {
  return stage ? `${path}?${STAGE_SEARCH_PARAM}=${stage}` : path;
}

/**
 * The build-assess area's pages. The projects and blueprints pages sit under Data Automation,
 * as in the console (#/bda/project, #/bda/blueprint). ARNs hold ":" and "/", so each is one
 * URL-encoded segment; "create" and "compare" are registered before the parameter routes.
 */
export const buildAssessPaths = {
  dataAutomation: DATA_AUTOMATION,
  projects: `${DATA_AUTOMATION}/projects`,
  createProject: `${DATA_AUTOMATION}/projects/create`,
  projectPattern: `${DATA_AUTOMATION}/projects/:projectArn`,
  project: (arn: string) => `${DATA_AUTOMATION}/projects/${pathSegment(arn)}`,
  editProjectPattern: `${DATA_AUTOMATION}/projects/:projectArn/edit`,
  editProject: (arn: string) => `${DATA_AUTOMATION}/projects/${pathSegment(arn)}/edit`,
  blueprints: `${DATA_AUTOMATION}/blueprints`,
  createBlueprint: `${DATA_AUTOMATION}/blueprints/create`,
  blueprintPattern: `${DATA_AUTOMATION}/blueprints/:blueprintArn`,
  blueprint: (arn: string, stage?: BlueprintStage) =>
    withStage(`${DATA_AUTOMATION}/blueprints/${pathSegment(arn)}`, stage),
  editBlueprintPattern: `${DATA_AUTOMATION}/blueprints/:blueprintArn/edit`,
  editBlueprint: (arn: string, stage?: BlueprintStage) =>
    withStage(`${DATA_AUTOMATION}/blueprints/${pathSegment(arn)}/edit`, stage),
  libraries: `${DATA_AUTOMATION}/libraries`,
  createLibrary: `${DATA_AUTOMATION}/libraries/create`,
  libraryPattern: `${DATA_AUTOMATION}/libraries/:libraryArn`,
  library: (arn: string) => `${DATA_AUTOMATION}/libraries/${pathSegment(arn)}`,
  addVocabularyPattern: `${DATA_AUTOMATION}/libraries/:libraryArn/add-vocabulary`,
  addVocabulary: (arn: string) => `${DATA_AUTOMATION}/libraries/${pathSegment(arn)}/add-vocabulary`,
  vocabularyPattern: `${DATA_AUTOMATION}/libraries/:libraryArn/vocabularies/:vocabularyId`,
  vocabulary: (arn: string, id: string) =>
    `${DATA_AUTOMATION}/libraries/${pathSegment(arn)}/vocabularies/${pathSegment(id)}`,
  evaluations: EVALUATIONS,
  evaluationsTab: (tab: EvaluationsTabId) => withTab(EVALUATIONS, tab),
  createEvaluation: `${EVALUATIONS}/create`,
  createJudgeEvaluation: `${EVALUATIONS}/create-judge`,
  createRagEvaluation: `${EVALUATIONS}/create-rag`,
  compareEvaluations: `${EVALUATIONS}/compare`,
  evaluationPattern: `${EVALUATIONS}/:jobArn`,
  evaluation: (arn: string) => `${EVALUATIONS}/${pathSegment(arn)}`,
};

/** Create project with the given blueprints chosen ("Add to project" > "Add to a new project"). */
export function createProjectWithBlueprints(blueprintArns: readonly string[]): string {
  const search = new URLSearchParams({
    [BLUEPRINTS_SEARCH_PARAM]: blueprintArns.join(BLUEPRINT_LIST_SEPARATOR),
  });
  return `${buildAssessPaths.createProject}?${search.toString()}`;
}

export function compareEvaluationsOf(jobArns: readonly string[]): string {
  const search = new URLSearchParams(jobArns.map((arn) => [JOB_SEARCH_PARAM, arn]));
  return `${buildAssessPaths.compareEvaluations}?${search.toString()}`;
}

export function readComparedJobs(searchParams: URLSearchParams): string[] {
  return [...new Set(searchParams.getAll(JOB_SEARCH_PARAM).filter(Boolean))];
}

export function readPreselectedBlueprints(searchParams: URLSearchParams): string[] {
  const value = searchParams.get(BLUEPRINTS_SEARCH_PARAM);
  return value ? value.split(BLUEPRINT_LIST_SEPARATOR).filter(Boolean) : [];
}
