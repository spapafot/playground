import type { StatusDisplay } from '../bedrock-format';

const FLOW_STATUSES: Partial<Record<string, StatusDisplay>> = {
  NotPrepared: { type: 'pending', label: 'Not prepared' },
  Preparing: { type: 'in-progress', label: 'Preparing' },
  Prepared: { type: 'success', label: 'Prepared' },
  Failed: { type: 'error', label: 'Failed' },
};

export function flowStatusDisplay(status: string): StatusDisplay | null {
  if (!status) return null;
  return FLOW_STATUSES[status] ?? { type: 'info', label: status };
}

const NODE_TYPE_LABELS: Partial<Record<string, string>> = {
  Input: 'Flow input',
  Output: 'Flow output',
  Condition: 'Condition',
  Iterator: 'Iterator',
  Collector: 'Collector',
  Prompt: 'Prompt',
  LambdaFunction: 'Lambda function',
  InlineCode: 'Inline code',
  KnowledgeBase: 'Knowledge base',
  Agent: 'Agent',
  Lex: 'Lex',
  Storage: 'S3 storage',
  Retrieval: 'S3 retrieval',
  Loop: 'DoWhile loop',
  LoopInput: 'Loop input',
  LoopController: 'Loop controller',
};

export function nodeTypeLabel(type: string): string {
  return NODE_TYPE_LABELS[type] ?? type;
}
