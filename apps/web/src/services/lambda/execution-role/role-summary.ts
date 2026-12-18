import type { RoleStatement } from './execution-role-api';

/** The console's names of the services functions use most; others show their IAM prefix. */
const SERVICE_LABELS = new Map<string, string>([
  ['*', 'All services'],
  ['apigateway', 'Amazon API Gateway'],
  ['bedrock', 'Amazon Bedrock'],
  ['cloudwatch', 'Amazon CloudWatch'],
  ['cognito-idp', 'Amazon Cognito User Pools'],
  ['dynamodb', 'Amazon DynamoDB'],
  ['ec2', 'Amazon EC2'],
  ['elasticfilesystem', 'Amazon EFS'],
  ['events', 'Amazon EventBridge'],
  ['kinesis', 'Amazon Kinesis'],
  ['kms', 'AWS Key Management Service'],
  ['lambda', 'AWS Lambda'],
  ['logs', 'Amazon CloudWatch Logs'],
  ['rds', 'Amazon RDS'],
  ['s3', 'Amazon S3'],
  ['secretsmanager', 'AWS Secrets Manager'],
  ['sns', 'Amazon SNS'],
  ['sqs', 'Amazon SQS'],
  ['xray', 'AWS X-Ray'],
]);
const ALL_RESOURCES = 'All resources';

export interface ServiceAccess {
  service: string;
  label: string;
  statements: RoleStatement[];
  actionCount: number;
  resourceCount: number;
}

export interface SummaryRow {
  name: string;
  details: string[];
}

function serviceOf(action: string): string {
  return action.split(':')[0] ?? action;
}

function actionsOf(statement: RoleStatement, service: string): string[] {
  return statement.actions.filter((action) => serviceOf(action) === service);
}

function resourceLabel(resource: string): string {
  return resource === '*' ? ALL_RESOURCES : resource;
}

/** The role's statements by the service of their actions, in the order of the service names. */
export function groupByService(statements: RoleStatement[]): ServiceAccess[] {
  const services = new Set(statements.flatMap(({ actions }) => actions.map(serviceOf)));
  return [...services]
    .map((service) => {
      const own = statements.filter((statement) => actionsOf(statement, service).length > 0);
      return {
        service,
        label: SERVICE_LABELS.get(service) ?? service,
        statements: own,
        actionCount: new Set(own.flatMap((statement) => actionsOf(statement, service))).size,
        resourceCount: new Set(own.flatMap(({ resources }) => resources)).size,
      };
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Rows of one name column, each with the "Allow: ..." lines that belong to it. */
function collectRows(entries: { name: string; detail: string }[]): SummaryRow[] {
  const rows = new Map<string, Set<string>>();
  for (const { name, detail } of entries) {
    const details = rows.get(name) ?? new Set<string>();
    details.add(detail);
    rows.set(name, details);
  }
  return [...rows].map(([name, details]) => ({ name, details: [...details] }));
}

export function rowsByResource({ service, statements }: ServiceAccess): SummaryRow[] {
  return collectRows(
    statements.flatMap((statement) =>
      statement.resources.flatMap((resource) =>
        actionsOf(statement, service).map((action) => ({
          name: resourceLabel(resource),
          detail: `${statement.effect}: ${action}`,
        })),
      ),
    ),
  );
}

export function rowsByAction({ service, statements }: ServiceAccess): SummaryRow[] {
  return collectRows(
    statements.flatMap((statement) =>
      actionsOf(statement, service).flatMap((action) =>
        statement.resources.map((resource) => ({
          name: action,
          detail: `${statement.effect}: ${resourceLabel(resource)}`,
        })),
      ),
    ),
  );
}

/** "Managed policy AWSLambdaBasicExecutionRole, statement 0". */
export function statementSource({ policyName, policyType, statementIndex }: RoleStatement): string {
  const kind = policyType === 'managed' ? 'Managed' : 'Inline';
  return `${kind} policy ${policyName}, statement ${statementIndex}`;
}
