import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl:
    'https://docs.aws.amazon.com/bedrock-agentcore/latest/devguide/what-is-bedrock-agentcore.html',
  topics: {
    Model: `
      The model of Amazon Bedrock that answers in this chat. Another choice here does not change the
      harness.
    `,
    'Create runtime': `
      Puts an agent on AgentCore Runtime. The emulator runs Python code from Amazon S3 when the
      agent is called. It keeps every other setting of this page, but starts no container.
    `,
    'Compute type': `
      microVMs start at once, and AWS manages them. Instances are EC2 instances of a capacity
      provider in your account, for long sessions or a GPU. They need runtime platform version V1.
    `,
    'Discovery URL': `
      The address at which an identity provider publishes its settings and keys. It ends in
      /.well-known/openid-configuration. For a user pool of Amazon Cognito, the address has the ID
      of the pool before that part.
    `,
    'Port configuration': `
      Without a change, an agent is called at the port and path of its protocol: 8080 and
      /invocations for HTTP and AG-UI, 8000 and /mcp for MCP, 9000 and / for A2A.
    `,
    Memory: `
      Lets an agent remember. Short-term memory keeps the events of a session. Long-term memory
      keeps what strategies extract from them, such as facts and preferences of the user.
    `,
    'Create memory': `
      Choose how long events are kept, and the strategies that extract long-term memories from them.
      Without a strategy, only the events are stored.
    `,
    Gateways: `
      A gateway turns APIs, Lambda functions and other services into tools that an agent can call
      with the Model Context Protocol (MCP), behind one address.
    `,
    Targets: `
      What the tools of a gateway call: a Lambda function, an API with an OpenAPI schema, or an MCP
      server. Each target has its own authorization, by which the gateway signs in to it.
    `,
    Branches: `
      Lines of versions of a configuration bundle. An edit adds a version to the branch of the current
      version and leaves the others as they are. New branches are made with the AWS CLI or an SDK.
    `,
    'Outbound Auth': `
      Stores the API keys and OAuth clients that agents use to call other services, so that no
      secret is in the code of an agent.
    `,
    'Add OAuth client': `
      Register an application at the provider first, then enter its client ID and secret here.
      Agents use it to get tokens, for themselves or for a user who agrees.
    `,
    Browser: `
      A web browser in the cloud that an agent can control. Each session runs isolated and ends
      after a while. Recordings show what the agent did.
    `,
    'Code interpreter': `
      A sandbox in which an agent can run code, for example to analyze data. Each session is
      isolated from the others.
    `,
    Profiles: `
      A browser profile keeps cookies and local data from one session to the next, so that an agent
      does not have to sign in again.
    `,
    'Configuration bundles': `
      A bundle keeps a version of the settings of an agent, so that you can compare versions and go
      back to an old one.
    `,
    Policy: `
      Rules in the Cedar language that say which tools an agent may call through a gateway, and with
      which values. The emulator keeps them but enforces none.
    `,
    'Policy engines': `
      A policy engine holds policies that are checked together. A gateway uses one policy engine,
      which either only logs its decisions or enforces them.
    `,
    'Batch evaluation': `
      Rates many sessions of an agent at once with evaluators, for example whether it reached the
      goal of the user or chose the right tools.
    `,
    'Create batch evaluation': `
      Choose the sessions to rate and the evaluators. The results show a score for each evaluator.
    `,
    'A/B Tests': `
      Compares what an agent uses today, the control, with something new, the variant. Each gets
      a share of the sessions of a gateway, and evaluation configurations measure both. The
      emulator keeps A/B tests but divides no sessions and measures nothing.
    `,
  },
};
