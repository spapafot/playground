export type SampleEventType = 'aws' | 'own';
export type PatternCreationMethod = 'schema' | 'form' | 'json';

/** One property of a schema and the value the pattern matches. */
export interface SchemaCondition {
  /** A path such as detail.customer.id. */
  property: string;
  value: string;
}

/** The event pattern and its sample event, as the rule wizard and the Sandbox edit them. */
export interface EventPatternDraft {
  eventPattern: string;
  sampleEvent: string;
  sampleEventType: SampleEventType;
  /** The AWS event schema the sample was made from. */
  sampleSchemaName: string;
  creationMethod: PatternCreationMethod;
  /** The pattern form's AWS service, such as aws.ec2. */
  patternSource: string;
  /** The pattern form's event type; empty for all the events of the service. */
  patternSchemaName: string;
  /** The registry and the schema whose properties the "Use schema" method offers. */
  schemaRegistry: string;
  schemaForPattern: string;
  schemaConditions: SchemaCondition[];
}

export interface EventPatternErrors {
  eventPattern?: string;
  sampleEvent?: string;
  patternSource?: string;
  schemaForPattern?: string;
}

export const DEFAULT_PATTERN_FORM: Omit<EventPatternDraft, 'eventPattern' | 'sampleEvent'> = {
  sampleEventType: 'own',
  sampleSchemaName: '',
  creationMethod: 'json',
  patternSource: '',
  patternSchemaName: '',
  schemaRegistry: '',
  schemaForPattern: '',
  schemaConditions: [],
};
