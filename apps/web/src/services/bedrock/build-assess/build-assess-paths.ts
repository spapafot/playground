import { bedrockPaths, pathSegment } from '../bedrock-paths';

const DATA_AUTOMATION = bedrockPaths.dataAutomation;
const EVALUATIONS = bedrockPaths.evaluations;

/** The query parameter Create project reads its preselected blueprints from. */
export const BLUEPRINTS_SEARCH_PARAM = 'blueprints';
const BLUEPRINT_LIST_SEPARATOR = ',';

/**
 * The build-assess area's pages. The projects and blueprints pages sit under Data Automation,
 * as in the console (#/bda/project, #/bda/blueprint). ARNs hold ":" and "/", so each is one
 * URL-encoded segment; "create" is registered before the parameter routes.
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
  blueprint: (arn: string) => `${DATA_AUTOMATION}/blueprints/${pathSegment(arn)}`,
  editBlueprintPattern: `${DATA_AUTOMATION}/blueprints/:blueprintArn/edit`,
  editBlueprint: (arn: string) => `${DATA_AUTOMATION}/blueprints/${pathSegment(arn)}/edit`,
  evaluations: EVALUATIONS,
  createEvaluation: `${EVALUATIONS}/create`,
  createJudgeEvaluation: `${EVALUATIONS}/create-judge`,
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

export function readPreselectedBlueprints(searchParams: URLSearchParams): string[] {
  const value = searchParams.get(BLUEPRINTS_SEARCH_PARAM);
  return value ? value.split(BLUEPRINT_LIST_SEPARATOR).filter(Boolean) : [];
}
