import type { LaunchPreview } from './launch-types';

const JSON_INDENT = 2;
const NEW_GROUP_PLACEHOLDER = '<new security group id>';

/** A single-quoted shell word; a quote inside becomes '\''. */
function shellQuote(text: string): string {
  return `'${text.replace(/'/g, "'\\''")}'`;
}

function command(
  operation: string,
  request: Record<string, unknown>,
  options: { endpoint: string; region: string },
): string {
  return [
    `aws ec2 ${operation} \\`,
    `  --endpoint-url ${options.endpoint} \\`,
    `  --region ${options.region} \\`,
    `  --cli-input-json ${shellQuote(JSON.stringify(request, null, JSON_INDENT))}`,
  ].join('\n');
}

/**
 * The AWS CLI commands of a launch, against the emulator. A new launch-wizard group comes
 * first; its ID is only known once it exists, so the later commands name a placeholder.
 */
export function buildCliPreview(
  preview: LaunchPreview,
  options: { endpoint: string; region: string },
): string {
  const commands: string[] = [];
  if (preview.createSecurityGroup) {
    commands.push(command('create-security-group', preview.createSecurityGroup, options));
    commands.push(`# Replace ${NEW_GROUP_PLACEHOLDER} below with the GroupId it returns.`);
  }
  if (preview.authorizeSecurityGroupIngress) {
    commands.push(
      command('authorize-security-group-ingress', preview.authorizeSecurityGroupIngress, options),
    );
  }
  commands.push(command('run-instances', preview.runInstances, options));
  return commands.join('\n\n');
}
