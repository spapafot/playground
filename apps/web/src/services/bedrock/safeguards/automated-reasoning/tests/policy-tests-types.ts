/** What the user enters for a test of an Automated Reasoning policy. */
export interface PolicyTestSettings {
  /** The question of a user. */
  input?: string;
  /** The answer of a model that is checked. */
  output: string;
  /** "VALID", "INVALID", ...; missing on a test that was made without one. */
  expectedResult?: string;
  confidenceThreshold?: number;
}

export interface PolicyTest {
  id: string;
  input: string | null;
  output: string;
  expectedResult: string;
  confidenceThreshold: number | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface PolicyTestResult {
  /** "SCHEDULED", "IN_PROGRESS", "COMPLETED", ... */
  status: string;
  /** "PASSED" or "FAILED", null until the run is completed. */
  runResult: string | null;
  actualResult: string | null;
  updatedAt: string | null;
}

export interface PolicyTestWithResult extends PolicyTest {
  /** Null while the test hasn't run on the build. */
  result: PolicyTestResult | null;
}

export interface PolicyTests {
  /** The build that the results are for and that a run uses, null without a completed build. */
  buildWorkflowId: string | null;
  tests: PolicyTestWithResult[];
}

export interface PolicyTestEdit extends PolicyTestSettings {
  /** The settings that the form was opened with. */
  loaded: PolicyTestSettings;
}

export interface TestRunInput {
  buildWorkflowId: string;
  /** All of the policy's tests when absent. */
  testIds?: string[];
}
