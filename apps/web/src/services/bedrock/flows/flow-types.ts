/** Shapes of the flow routes (apps/api/src/services/bedrock/flows). */

export interface FlowSummary {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  /** NotPrepared, Preparing, Prepared or Failed. */
  status: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface FlowNodeInput {
  name: string;
  type: string;
  expression: string;
  /** Only inside a loop. */
  category?: string;
}

export interface FlowNodeOutput {
  name: string;
  type: string;
}

export interface FlowNode {
  name: string;
  type: string;
  /** One member, named after the type of the node. */
  configuration?: Record<string, unknown>;
  inputs?: FlowNodeInput[];
  outputs?: FlowNodeOutput[];
}

export interface FlowConnection {
  name: string;
  /** Data or Conditional. */
  type: string;
  source: string;
  target: string;
  configuration?: {
    data?: { sourceOutput: string; targetInput: string };
    conditional?: { condition: string };
  };
}

export interface FlowDefinition {
  nodes?: FlowNode[];
  connections?: FlowConnection[];
}

export interface FlowValidation {
  /** Error or Warning. */
  severity: string;
  message: string;
  cause: string | null;
  /** The node or the connection that the message is about; both null for the whole flow. */
  node: string | null;
  connection: string | null;
}

interface FlowSettings {
  roleArn: string;
  kmsKeyArn: string | null;
  /** Null until the first save in the flow builder. */
  definition: FlowDefinition | null;
}

export interface Flow extends FlowSummary, FlowSettings {
  validations: FlowValidation[];
}

export interface FlowVersionSummary {
  version: string;
  status: string;
  createdAt: string | null;
}

export interface FlowVersion extends Omit<FlowSummary, 'updatedAt'>, FlowSettings {
  version: string;
}

export interface FlowAlias {
  id: string;
  arn: string;
  name: string;
  description: string | null;
  version: string;
  createdAt: string | null;
  updatedAt: string | null;
}

export interface FlowValue {
  name: string;
  content: unknown;
}

/** What went into a node and what came out of it in a test run. */
export interface FlowTraceStep {
  nodeName: string;
  inputs: FlowValue[];
  outputs: FlowValue[];
}

export interface FlowRun {
  /** One per flow output node that ran; after an iterator, one per item. */
  outputs: { nodeName: string; content: unknown }[];
  /** In the order in which the nodes ran. */
  steps: FlowTraceStep[];
}

export interface CreateFlowInput {
  name: string;
  description?: string;
  roleArn: string;
  kmsKeyArn?: string;
}

/** A field that is left out stays as it is. */
export interface UpdateFlowInput {
  name?: string;
  description?: string;
  roleArn?: string;
  definition?: FlowDefinition;
  /** The definition that the flow builder was opened with. */
  loaded?: { definition: FlowDefinition | null };
}

export interface CreateFlowAliasInput {
  name: string;
  description?: string;
  /** Without it a new version is published for the alias. */
  version?: string;
}

/** A field that is left out stays as it is. */
export interface UpdateFlowAliasInput {
  name?: string;
  description?: string;
  /** Null publishes a new version for the alias. */
  version?: string | null;
  loaded?: { version: string };
}
