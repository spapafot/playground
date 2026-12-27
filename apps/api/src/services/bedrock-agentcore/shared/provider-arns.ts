// The ARNs that Outbound Auth gives them (docs/screens/agentcore-identity-memory.md)
export const OAUTH_PROVIDER_ARN_PATTERN =
  /^arn:[^:]+:bedrock-agentcore:[^:]+:[0-9]{12}:token-vault\/[\w-]{1,64}\/oauth2credentialprovider\/[\w-]{1,128}$/;
export const API_KEY_PROVIDER_ARN_PATTERN =
  /^arn:[^:]+:bedrock-agentcore:[^:]+:[0-9]{12}:token-vault\/[\w-]{1,64}\/apikeycredentialprovider\/[\w-]{1,128}$/;
