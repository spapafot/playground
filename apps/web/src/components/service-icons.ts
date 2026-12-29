/** One service icon inside public/service-icons. */
export interface ServiceIconRef {
  /** File name without the .svg extension: the service key, for example "s3". */
  name: string;
}

/**
 * Lucide glyphs (ISC, public/service-icons/LICENSE), one file per service, with the stroke in
 * the colour of the service's AWS category. The comment names the source glyph of each file.
 */
export const SERVICE_ICONS = {
  s3: { name: 's3' }, // archive
  sqs: { name: 'sqs' }, // inbox
  sns: { name: 'sns' }, // bell-ring
  eventbridge: { name: 'eventbridge' }, // workflow
  dynamodb: { name: 'dynamodb' }, // database-zap
  rds: { name: 'rds' }, // database
  iam: { name: 'iam' }, // id-card
  cloudwatch: { name: 'cloudwatch' }, // activity
  lambda: { name: 'lambda' }, // square-function
  ec2: { name: 'ec2' }, // server
  lightsail: { name: 'lightsail' }, // sailboat
  ecr: { name: 'ecr' }, // container
  ecs: { name: 'ecs' }, // boxes
  apigateway: { name: 'apigateway' }, // waypoints
  vpc: { name: 'vpc' }, // network
  cognito: { name: 'cognito' }, // users
  secretsmanager: { name: 'secretsmanager' }, // lock-keyhole
  kms: { name: 'kms' }, // key-round
  bedrock: { name: 'bedrock' }, // sparkles
  'bedrock-agentcore': { name: 'bedrock-agentcore' }, // bot
  amplify: { name: 'amplify' }, // rocket
  cloudformation: { name: 'cloudformation' }, // layers
  stepfunctions: { name: 'stepfunctions' }, // route
  ssm: { name: 'ssm' }, // sliders-horizontal
  acm: { name: 'acm' }, // file-badge
  route53: { name: 'route53' }, // signpost
  waf: { name: 'waf' }, // brick-wall-shield
  kinesis: { name: 'kinesis' }, // waves
  firehose: { name: 'firehose' }, // droplets
  cloudfront: { name: 'cloudfront' }, // globe
} as const satisfies Record<string, ServiceIconRef>;

/** URL of the icon file. The SVG scales, so every display size uses the same file. */
export function serviceIconUrl(icon: ServiceIconRef): string {
  return `${import.meta.env.BASE_URL}service-icons/${icon.name}.svg`;
}
