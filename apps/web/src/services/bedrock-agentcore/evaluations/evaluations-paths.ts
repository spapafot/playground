import { agentCorePaths, pathSegment } from '../agentcore-paths';
import { withTab } from '../components/tab-param';

export type EvaluationTabId = 'batch-evaluation' | 'evaluation-configurations' | 'evaluators';
export const EVALUATION_TAB_IDS: readonly EvaluationTabId[] = [
  'batch-evaluation',
  'evaluation-configurations',
  'evaluators',
];

const EVALUATORS_PATH = `${agentCorePaths.evaluations}/evaluators`;
const CONFIGURATIONS_PATH = `${agentCorePaths.evaluations}/evaluation-configurations`;

export const evaluationPaths = {
  tab: (tab: EvaluationTabId) => withTab(agentCorePaths.evaluations, tab),
  createEvaluator: `${EVALUATORS_PATH}/create`,
  evaluatorPattern: `${EVALUATORS_PATH}/:evaluatorId`,
  evaluator: (id: string) => `${EVALUATORS_PATH}/${pathSegment(id)}`,
  editEvaluatorPattern: `${EVALUATORS_PATH}/:evaluatorId/edit`,
  editEvaluator: (id: string) => `${EVALUATORS_PATH}/${pathSegment(id)}/edit`,
  createConfiguration: `${CONFIGURATIONS_PATH}/create`,
  configurationPattern: `${CONFIGURATIONS_PATH}/:configurationId`,
  configuration: (id: string) => `${CONFIGURATIONS_PATH}/${pathSegment(id)}`,
  editConfigurationPattern: `${CONFIGURATIONS_PATH}/:configurationId/edit`,
  editConfiguration: (id: string) => `${CONFIGURATIONS_PATH}/${pathSegment(id)}/edit`,
} as const;
