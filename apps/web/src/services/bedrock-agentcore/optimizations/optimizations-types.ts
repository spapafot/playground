export type AbTestExecutionStatus = 'NOT_STARTED' | 'RUNNING' | 'PAUSED' | 'STOPPED';

export interface AbTestSummary {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  executionStatus: AbTestExecutionStatus | null;
  createdAt: string | null;
  updatedAt: string | null;
}

interface TargetReference {
  targetName: string;
}

export interface BundleReference {
  bundleArn: string;
  versionId: string;
}

/**
 * What one variant runs: a target of the gateway, or one version of a configuration bundle. The
 * service also stores both for one variant, which no form makes but the SDK and the CLI can.
 */
export type AbTestCandidate =
  | ({ type: 'TARGET' } & TargetReference)
  | ({ type: 'BUNDLE' } & BundleReference)
  | ({ type: 'TARGET_AND_BUNDLE' } & TargetReference & BundleReference);

/** The service replaces the variants as a whole. A stored variant can lack its candidate. */
export interface AbTestVariants<Candidate = AbTestCandidate | null> {
  control: Candidate;
  treatment: Candidate;
  /** The control gets the rest of the traffic. */
  treatmentPercentage: number;
}

/** The ARN of one evaluation configuration for both variants, or one ARN for each. */
export interface AbTestEvaluation {
  sharedArn: string | null;
  controlArn: string | null;
  treatmentArn: string | null;
}

export interface AbTest extends AbTestSummary {
  gatewayId: string;
  variants: AbTestVariants;
  /** Null for every path of the gateway. */
  targetPath: string | null;
  evaluation: AbTestEvaluation;
  roleArn: string | null;
  startedAt: string | null;
  stoppedAt: string | null;
}

export interface AbTestSettings {
  name: string;
  description?: string;
  variants: AbTestVariants<AbTestCandidate>;
  targetPath: string | null;
  evaluation: AbTestEvaluation;
}

export interface CreateAbTestInput extends AbTestSettings {
  gatewayId: string;
  roleArn: string;
  isStarted: boolean;
}

/** Only what the user changed. */
export interface UpdateAbTestInput extends Partial<AbTestSettings> {
  roleArn?: string;
  executionStatus?: AbTestExecutionStatus;
  /** The same settings, as the page was opened with them. */
  loaded: Partial<AbTest>;
}
