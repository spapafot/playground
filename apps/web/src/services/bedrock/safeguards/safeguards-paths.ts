import { bedrockPaths, pathSegment } from '../bedrock-paths';

const GUARDRAILS_PATH = bedrockPaths.guardrails;
const POLICIES_PATH = bedrockPaths.automatedReasoning;

/** The safeguards area's pages; the create paths copy the console's hash routes. */
export const safeguardsPaths = {
  guardrails: GUARDRAILS_PATH,
  createGuardrail: `${GUARDRAILS_PATH}/create`,
  guardrailPattern: `${GUARDRAILS_PATH}/:guardrailId`,
  editGuardrailPattern: `${GUARDRAILS_PATH}/:guardrailId/edit`,
  guardrail: (guardrailId: string) => `${GUARDRAILS_PATH}/${pathSegment(guardrailId)}`,
  editGuardrail: (guardrailId: string) => `${GUARDRAILS_PATH}/${pathSegment(guardrailId)}/edit`,
  policies: POLICIES_PATH,
  createPolicy: `${POLICIES_PATH}/create`,
  policyPattern: `${POLICIES_PATH}/:policyId`,
  editPolicyPattern: `${POLICIES_PATH}/:policyId/edit`,
  /** The address that the tests had as a page of their own. */
  policyTestsPattern: `${POLICIES_PATH}/:policyId/tests`,
  policyBuildPattern: `${POLICIES_PATH}/:policyId/builds/:buildWorkflowId`,
  policy: (policyId: string) => `${POLICIES_PATH}/${pathSegment(policyId)}`,
  editPolicy: (policyId: string) => `${POLICIES_PATH}/${pathSegment(policyId)}/edit`,
  policyTests: (policyId: string) => `${POLICIES_PATH}/${pathSegment(policyId)}?tab=tests`,
  /** The tab with the builds. */
  policyDetails: (policyId: string) => `${POLICIES_PATH}/${pathSegment(policyId)}?tab=details`,
  policyBuild: (policyId: string, buildWorkflowId: string) =>
    `${POLICIES_PATH}/${pathSegment(policyId)}/builds/${pathSegment(buildWorkflowId)}`,
} as const;
