export type EvaluatorLevel = 'SESSION' | 'TRACE' | 'TOOL_CALL';
export type RatingScaleType = 'NUMERICAL' | 'CATEGORICAL';

export interface EvaluatorSummary {
  id: string;
  arn: string;
  name: string;
  /** "Builtin", "Custom", "CustomCode" or another kind of the service. */
  type: string | null;
  description: string | null;
  level: string | null;
  status: string | null;
  /** True for a built-in one, and while an enabled evaluation configuration uses it. */
  isLocked: boolean;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface RatingLevel {
  label: string;
  definition: string;
  /** Only on a numerical scale. */
  value?: number;
}

export interface RatingScale {
  type: RatingScaleType;
  levels: RatingLevel[];
}

export interface Judge {
  instructions: string;
  /** Null for a model that is not one of Amazon Bedrock. */
  modelId: string | null;
  maxTokens: number | null;
  temperature: number | null;
  topP: number | null;
  /** Null for a scale of another kind, such as one with several dimensions. */
  ratingScale: RatingScale | null;
  /** Settings that no form has, by their name in the API of the service. */
  otherSettings: string[];
}

export interface EvaluatorLambda {
  functionArn: string;
  timeoutSeconds: number | null;
}

export interface Evaluator extends EvaluatorSummary {
  judge: Judge | null;
  lambda: EvaluatorLambda | null;
}

/** Null removes an optional setting. */
export interface JudgeInput {
  instructions: string;
  modelId: string;
  maxTokens: number | null;
  temperature: number | null;
  topP: number | null;
  ratingScale: RatingScale;
}

export interface CreateEvaluatorInput {
  name: string;
  description?: string;
  level: EvaluatorLevel;
  judge?: JudgeInput;
  lambda?: EvaluatorLambda;
}

/** Only what the user changed. */
export interface UpdateEvaluatorInput {
  description?: string;
  level?: EvaluatorLevel;
  judge?: Partial<JudgeInput>;
  lambda?: Partial<EvaluatorLambda>;
  loaded: { updatedAt: string | null };
}

export type FilterOperator =
  | 'Equals'
  | 'NotEquals'
  | 'Contains'
  | 'NotContains'
  | 'GreaterThan'
  | 'GreaterThanOrEqual'
  | 'LessThan'
  | 'LessThanOrEqual';

export interface EvaluationFilter {
  key: string;
  operator: FilterOperator;
  value: string | number | boolean;
}

export interface EvaluationConfigurationSummary {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  status: string | null;
  isEnabled: boolean;
  failureReason: string | null;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface EvaluationConfiguration extends EvaluationConfigurationSummary {
  serviceNames: string[];
  logGroupNames: string[];
  logGroupNamePrefixes: string[];
  evaluatorIds: string[];
  samplingPercentage: number | null;
  sessionTimeoutMinutes: number | null;
  filters: EvaluationFilter[];
  roleArn: string | null;
  outputLogGroupName: string | null;
  /** Settings that no form has, by their name in the API of the service. */
  otherSettings: string[];
}

export interface EvaluationSettings {
  description?: string;
  serviceNames: string[];
  logGroupNames: string[];
  logGroupNamePrefixes: string[];
  evaluatorIds: string[];
  samplingPercentage: number;
  /** Null for the default of the service. */
  sessionTimeoutMinutes: number | null;
  filters: EvaluationFilter[];
}

export interface CreateEvaluationConfigurationInput extends EvaluationSettings {
  name: string;
  roleArn: string;
  isEnabled: boolean;
}

/** Only what the user changed. */
export interface UpdateEvaluationConfigurationInput extends Partial<EvaluationSettings> {
  roleArn?: string;
  isEnabled?: boolean;
  /** Left out to enable or disable, which touches nothing else. */
  loaded?: { updatedAt: string | null };
}
