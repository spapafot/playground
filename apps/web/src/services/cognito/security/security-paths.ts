import { applicationsPaths } from '../applications/applications-paths';
import { cognitoPaths } from '../cognito-paths';

// The console's own segment for the web ACL (.../security/aws-waf/edit/acl)
const EDIT_WEB_ACL_SEGMENT = 'edit/acl';
const EDIT_ENFORCEMENT_SEGMENT = 'edit/enforcement-mode';
const EDIT_RESPONSES_SEGMENT = 'edit/risk-responses';
const EDIT_LOG_STREAMING_SEGMENT = 'edit/user-activity-logs';
const EDIT_CLIENT_SEGMENT = 'edit/threat-protection';

export const securityPaths = {
  editWebAclPattern: `${cognitoPaths.sectionPattern('awsWaf')}/${EDIT_WEB_ACL_SEGMENT}`,
  editWebAcl: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'awsWaf')}/${EDIT_WEB_ACL_SEGMENT}`,
  editEnforcementPattern: `${cognitoPaths.sectionPattern('threatProtection')}/${EDIT_ENFORCEMENT_SEGMENT}`,
  editEnforcement: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'threatProtection')}/${EDIT_ENFORCEMENT_SEGMENT}`,
  editResponsesPattern: `${cognitoPaths.sectionPattern('threatProtection')}/${EDIT_RESPONSES_SEGMENT}`,
  editResponses: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'threatProtection')}/${EDIT_RESPONSES_SEGMENT}`,
  editLogStreamingPattern: `${cognitoPaths.sectionPattern('logStreaming')}/${EDIT_LOG_STREAMING_SEGMENT}`,
  editLogStreaming: (poolId: string) =>
    `${cognitoPaths.section(poolId, 'logStreaming')}/${EDIT_LOG_STREAMING_SEGMENT}`,
  editClientPattern: `${applicationsPaths.appClientPattern}/${EDIT_CLIENT_SEGMENT}`,
  editClient: (poolId: string, clientId: string) =>
    `${applicationsPaths.appClient(poolId, clientId)}/${EDIT_CLIENT_SEGMENT}`,
};
