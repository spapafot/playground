import type { FunctionDetail } from '../lambda-types';

const TEMPLATE_COMMENT = `# This AWS SAM template was generated from your function's configuration. The triggers, the
# destinations and the code of the function are not part of it: set CodeUri to the folder or the
# .zip file with your code.
`;
const INDENT = '  ';
const NO_SNAP_START = 'None';
/** Text YAML reads back as the same string without quotes. */
const PLAIN_TEXT_PATTERN = /^[A-Za-z_/.$][\w./:$@-]*$/;
/** Words YAML 1.1 readers, such as CloudFormation's, take for a boolean or null. */
const RESERVED_WORD_PATTERN = /^(true|false|yes|no|on|off|y|n|null)$/i;

type YamlValue = string | number | boolean | YamlValue[] | YamlMap;
interface YamlMap {
  /** Undefined entries are left out. */
  [key: string]: YamlValue | undefined;
}

function toScalar(value: string | number | boolean): string {
  if (typeof value !== 'string') return String(value);
  const isPlain =
    PLAIN_TEXT_PATTERN.test(value) && !RESERVED_WORD_PATTERN.test(value) && !value.endsWith(':');
  return isPlain ? value : JSON.stringify(value);
}

function toYamlLines(value: YamlMap): string[] {
  return Object.entries(value).flatMap(([key, entry]) => {
    if (entry === undefined) return [];
    const name = toScalar(key);
    if (Array.isArray(entry)) {
      return [
        `${name}:`,
        ...entry.flatMap((item) => {
          const lines = typeof item === 'object' ? toYamlLines(item as YamlMap) : [toScalar(item)];
          return lines.map((line, index) => `${INDENT}${index === 0 ? '- ' : INDENT}${line}`);
        }),
      ];
    }
    if (typeof entry === 'object') {
      return [`${name}:`, ...toYamlLines(entry).map((line) => `${INDENT}${line}`)];
    }
    return [`${name}: ${toScalar(entry)}`];
  });
}

function whenFilled<Item extends YamlValue>(items: Item[]): Item[] | undefined {
  return items.length > 0 ? items : undefined;
}

/** "Template" in the function overview: the function as an AWS SAM resource. */
export function toSamTemplate(detail: FunctionDetail): string {
  const hasEnvironment = Object.keys(detail.environment).length > 0;
  const resourceId = detail.functionName.replace(/[^A-Za-z0-9]/g, '') || 'Function';
  const template: YamlMap = {
    AWSTemplateFormatVersion: '2010-09-09',
    Transform: 'AWS::Serverless-2016-10-31',
    Description: 'An AWS Serverless Application Model template describing your function.',
    Resources: {
      [resourceId]: {
        Type: 'AWS::Serverless::Function',
        Properties: {
          FunctionName: detail.functionName,
          CodeUri: '.',
          Description: detail.description || undefined,
          MemorySize: detail.memorySize,
          Timeout: detail.timeout,
          Handler: detail.handler ?? undefined,
          Runtime: detail.runtime ?? undefined,
          Architectures: detail.architectures,
          EphemeralStorage: { Size: detail.ephemeralStorageSize },
          Role: detail.role,
          Environment: hasEnvironment ? { Variables: detail.environment } : undefined,
          KmsKeyArn: detail.kmsKeyArn ?? undefined,
          Layers: whenFilled(detail.layers.map(({ arn }) => arn)),
          VpcConfig: detail.vpc
            ? {
                SecurityGroupIds: detail.vpc.securityGroupIds,
                SubnetIds: detail.vpc.subnetIds,
              }
            : undefined,
          FileSystemConfigs: whenFilled(
            detail.fileSystems.map(({ arn, localMountPath }) => ({
              Arn: arn,
              LocalMountPath: localMountPath,
            })),
          ),
          Tracing: detail.tracingMode ?? undefined,
          SnapStart:
            detail.snapStart && detail.snapStart !== NO_SNAP_START
              ? { ApplyOn: detail.snapStart }
              : undefined,
        },
      },
    },
  };
  return `${TEMPLATE_COMMENT}${toYamlLines(template).join('\n')}\n`;
}
