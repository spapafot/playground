import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/lambda/latest/dg/welcome.html',
  topics: {
    'Create Event Function': `
      An Event Function runs your code when something calls it: a request, a message, a schedule or
      a change in another service. You pay only while it runs.

      Start from an empty function, a blueprint or a container image.
    `,
    'Function overview': `
      Shows the function with its triggers on the left and its destinations on the right. Choose a
      trigger or a destination to see its settings.
    `,
    'Code source': `
      Edit the code of the function in the browser, test it and deploy it. A change has an effect
      only after you deploy it.

      Large packages and container images cannot be edited here.
    `,
    'Code properties': `
      The size of the deployment package, its SHA-256 hash and the time of the last change. The hash
      tells you whether two functions run the same package.
    `,
    'General configuration': `
      The memory, the ephemeral storage, the timeout and SnapStart of the function. More memory also
      gives the function more CPU.
    `,
    'Basic settings': `
      The memory, the ephemeral storage, the timeout and the execution role of the function. More
      memory also gives the function more CPU, so a function can become faster and not cost more.
    `,
    Memory: `
      Between 128 MB and 10,240 MB. Lambda gives CPU in proportion to the memory, so a function that
      computes a lot often runs faster with more memory.
    `,
    'Ephemeral storage': `
      The size of the /tmp directory, between 512 MB and 10,240 MB. The files stay while the same
      execution environment is used again, but you cannot rely on that.
    `,
    SnapStart: `
      SnapStart takes a snapshot of the function after it has started, and resumes new environments
      from it. That makes the first call much faster. It works on published versions only.

      Code that creates unique values or opens connections at the start has to do so again after a
      resume.
    `,
    Runtime: `
      The language and version that run your code. AWS adds security updates to a runtime as long as
      it is supported. Some time after a runtime is deprecated, Lambda accepts no new functions
      with it.
    `,
    'Runtime settings': `
      The runtime, the handler and the architecture of the function. The handler is the method that
      Lambda calls.
    `,
    'Update runtime version': `
      Decides when the function moves to a new patch version of its runtime: automatically, only
      when you change the function, or never until you choose a version yourself.
    `,
    'Runtime version ARN': `
      The ARN of one exact runtime version. Use it to stay on that version, or to go back to it when
      a new version causes a problem.
    `,
    Handler: `
      The method in your code that Lambda calls, written as file name, dot and function name, for
      example index.handler. The form differs from language to language.
    `,
    Architecture: `
      arm64 runs on AWS Graviton processors and usually costs less for the same work. x86_64 fits
      code or libraries that were built for Intel and AMD processors.

      Compiled dependencies have to match the architecture.
    `,
    Applications: `
      An application is a stack of CloudFormation with at least one Lambda function, together with
      its triggers, tables and other resources. A template of AWS SAM makes one too.

      The name opens the resources of the stack. Change or delete an application there, so that its
      resources stay together.
    `,
    Layers: `
      A layer is a ZIP archive with libraries, a custom runtime or data that several functions
      share. Its content is available under /opt. A function can use up to five layers.

      Each change of a layer creates a new version. A function keeps its version until you choose
      another.
    `,
    Versions: `
      A version is a fixed copy of the code and the settings of a function. Publish one when you
      want a state that never changes. $LATEST is the copy that you edit.
    `,
    Aliases: `
      An alias is a name such as prod that points to a version. Callers use the alias, and you move
      it to a new version without changing them.

      It can also split the traffic between two versions, for a careful release.
    `,
    'Alias configuration': `
      Choose the version that the alias points to. With a weight, a second version receives that
      share of the calls.
    `,
    Triggers: `
      A trigger is a service or a resource that calls the function, such as an API, a bucket or a
      queue. For queues and streams, Lambda reads the records itself through an event source
      mapping.
    `,
    'Trigger configuration': `
      Choose the source that should call the function. The console adds the permission that the
      source needs. For queues and streams, the execution role of the function needs permission to
      read them.
    `,
    'Event source mappings': `
      An event source mapping reads records from a queue or a stream and calls a function with
      batches of them. You can set the batch size, a filter and what happens when a batch fails.
    `,
    Destinations: `
      A destination receives a record of each asynchronous call: one for success, one for failure.
      It can be an SQS queue, an SNS topic, another function, an event bus or, for failures, a
      bucket.

      For streams, a destination receives the batches that failed.
    `,
    'Destination configuration': `
      Choose when to send a record and where to. The execution role of the function needs permission
      to write to the destination.
    `,
    'Asynchronous invocation': `
      For an asynchronous call Lambda puts the event in a queue and answers at once. It tries again
      up to two times when the function fails. Here you set the number of tries, the maximum age of
      an event and what happens to events that fail.
    `,
    Concurrency: `
      Concurrency is the number of calls that the function works on at the same time. Reserved
      concurrency keeps a part of the account limit for this function, and is also its upper limit.
      With 0 the function does not run.
    `,
    'Provisioned concurrency configurations': `
      Provisioned concurrency keeps a number of environments of a version or an alias ready, so that
      they answer without a cold start. It costs money while it is on, also without calls.
    `,
    'Recursive loop detection': `
      Lambda can stop a function that calls itself again and again through SQS, SNS or S3. Allow
      such loops only when your design needs them, because they can become expensive.
    `,
    'Function URL': `
      A function URL is an HTTPS address for the function, without an API in front of it. Access is
      open to everyone (NONE) or only to signed requests of IAM users and roles (AWS_IAM).
    `,
    'Invoke mode': `
      BUFFERED returns the answer when it is complete. RESPONSE_STREAM sends it in parts while the
      function writes them, so the first bytes arrive earlier and the answer can be larger.
    `,
    'Resource-based policy statements': `
      These statements say which services and accounts may call the function. The console adds one
      when you create a trigger. The execution role is something else: it says what the function
      itself may do.
    `,
    'Policy statement': `
      One permission of the function policy: who may call the function (the principal), for which
      action, and optionally only from one source, such as one API or one bucket.
    `,
    VPC: `
      Connect the function to a VPC when it needs private resources, such as a database. It then
      reaches the internet only from a private subnet with a route to a NAT gateway, or to an
      egress-only internet gateway for IPv6.

      The execution role needs permission to manage network interfaces.
    `,
    'File system': `
      The function can mount an Amazon EFS or Amazon S3 file system under a path in /mnt. Use it for
      files that are larger than /tmp allows, or that several functions share. The function has to
      be in the VPC of the file system.
    `,
    'Connect to RDS database': `
      Connects the function to a database, directly or through RDS Proxy. The console sets up the
      security groups so that the function can reach the database.

      A proxy shares connections. It helps when many copies of a function open connections at the
      same time.
    `,
    'RDS databases': `
      The databases that this function is connected to, with the proxy it uses. The connection
      consists of the VPC settings of the function and the rules of the security groups.
    `,
    'State machines': `
      A state machine of Step Functions calls functions and other services in steps, with retries,
      branches and waits. The list has the state machines with a task that calls this function.
    `,
    'Logging configuration': `
      Choose the format of the logs (text or JSON), the lowest level to keep and the log group. With
      JSON, CloudWatch can filter the logs by their fields.
    `,
    Monitor: `
      Charts of the function from CloudWatch: how often it was called, how long it ran, its errors
      and its throttled calls. The log of each call is in CloudWatch Logs.
    `,
    'Additional monitoring tools': `
      AWS X-Ray traces show where a request spends its time. CloudWatch Lambda Insights adds metrics
      such as CPU and memory use.
    `,
    'Code signing configuration': `
      Code signing makes sure that only code from publishers you trust is deployed. The
      configuration names the signing profiles that are allowed, and whether other code is refused
      or only reported.
    `,
    'Code signing configurations': `
      A code signing configuration names the signing profiles whose code you trust, and whether
      other code is refused or only reported. Several functions can use the same one.
    `,
    'Test event': `
      A test event is the JSON that Lambda passes to your function when you choose Test. Save the
      events that you use often. Templates show what the events of other services look like.
    `,
    'Custom settings': `
      Choose settings that differ from the defaults: the architecture, the execution role, a
      function URL, a VPC, encryption and tags. You can change most of them later.
    `,
    General: `
      The processor type, and the IAM role that the function uses. Without a choice, the function
      gets x86_64 and a new role that may only write logs.
    `,
    Networking: `
      How the function is reached and what it reaches: an HTTPS address of its own, a separate
      environment for each tenant, and a connection to your VPC. Tenant isolation can be turned on
      only when the function is created.
    `,
    'Security & governance': `
      Code signing accepts only code from publishers that you trust. A KMS key of your own encrypts
      the deployment package. Tags help you to find functions and to sort your bill.
    `,
    'Capacity providers': `
      A capacity provider runs functions on EC2 instances in your VPC that Lambda manages. You
      choose the instance types and pay for the instances instead of each call. It fits a steady
      load.
    `,
    'MicroVM images': `
      An image holds the operating system and the files that a MicroVM starts from. Each change
      creates a new version of the image.
    `,
    'Network connectors': `
      A network connector sends the outbound traffic of MicroVMs and Web Functions through your VPC,
      so that they can reach private resources. It names the subnets and the security groups to use.
    `,
    'Web Functions': `
      A Web Function runs your own web server and serves it on an HTTPS address. Each change of the
      code is a revision, and an endpoint can move its traffic from one revision to the next step by
      step.
    `,
  },
};
