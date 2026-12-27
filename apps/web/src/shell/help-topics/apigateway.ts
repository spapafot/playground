import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/apigateway/latest/developerguide/welcome.html',
  topics: {
    'Choose an API type': `
      HTTP APIs have a low latency and a low price, and cover most needs. REST APIs offer more, such
      as API keys, request validation and caching. WebSocket APIs keep a connection open, so that
      the server can send messages too.
    `,
    'Create REST API': `
      Start with an empty API, copy one of your APIs, import an OpenAPI definition or open an
      example.

      Nothing is public until you deploy the API to a stage.
    `,
    'Configure routes': `
      A route is an HTTP method with a path, such as GET /pets. API Gateway sends a request to the
      integration of the route that matches best. The $default route catches everything else.
    `,
    'Route and method': `
      A route is an HTTP method with a path. A part in braces, such as /pets/{id}, is a parameter. A
      plus sign, as in /{proxy+}, matches the rest of the path. ANY matches every method.
    `,
    'Configure stages': `
      A stage is a deployed copy of the API with its own address, for example dev or prod. The
      $default stage answers at the root of the address.

      With automatic deployment, every change goes live at once.
    `,
    'Stage details': `
      The address of the stage, its last deployment and whether changes are deployed automatically.
      Stage variables let one API use other backends in each stage.
    `,
    Integrations: `
      An integration is the backend of a route: a Lambda function, an HTTP address, a private
      resource in a VPC or an AWS service. One integration can serve several routes.
    `,
    'Integration details': `
      The type and the address of the backend, how long API Gateway waits for it, and the version of
      the event that a Lambda function receives.
    `,
    'Integration type': `
      The backend that answers the requests: a Lambda function, an HTTP address, a mock answer from
      API Gateway itself, another AWS service or a private resource in your VPC.
    `,
    'Lambda proxy integration': `
      API Gateway passes the whole request to the function as one event, and expects an answer with
      a status code, headers and a body. Without it you map the request and the response yourself.
    `,
    'HTTP proxy integration': `
      API Gateway passes the request and the answer through without a change. Without it you map the
      request and the response yourself.
    `,
    'VPC proxy integration': `
      API Gateway passes the request to your private resource, and its answer to the client, without
      a change. Without it you map the request and the response yourself.
    `,
    'Proxy resource': `
      A proxy resource catches every request below its path, for example /{proxy+}. Use it when the
      backend does the routing itself.
    `,
    'Configure CORS': `
      Browsers let a page read an answer from another domain only when that domain allows it. Set
      the origins, methods and headers that web pages may use with this API. API Gateway then
      answers the preflight requests itself.
    `,
    'Cross-Origin Resource Sharing': `
      Browsers let a page read an answer from another domain only when that domain allows it. Set
      the origins, methods and headers that web pages may use with this API.
    `,
    Throttling: `
      Limits the requests per second (rate) and the size of a short peak (burst). Requests above the
      limit get the answer 429. A route can have its own limits.
    `,
    Metrics: `
      Detailed metrics count the requests, the errors and the latency of each route in CloudWatch,
      not only of the whole stage. CloudWatch charges for them.
    `,
    'IP address type': `
      IPv4 lets only IPv4 clients reach the API. Dualstack lets IPv4 and IPv6 clients reach it.
    `,
    'Security policy': `
      The lowest TLS version, and the ciphers, that a client may use for its connection. A newer
      policy is safer but shuts out old clients.
    `,
    'Reimport an OpenAPI 3 definition': `
      Replaces the routes, integrations and settings of this API with those of an OpenAPI 3.0 file.
      Everything that is not in the file is removed. The address of the API stays the same.
    `,
    Export: `
      Writes the API as an OpenAPI 3.0 definition in JSON or YAML. Use it as documentation, to
      generate a client or to create the same API elsewhere. The extensions keep the settings that
      only API Gateway knows.
    `,
  },
};
