import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/step-functions/latest/dg/welcome.html',
  topics: {
    Definition: `
      The workflow in the Amazon States Language, a JSON document. StartAt names the first state,
      States holds all of them, and Next or End says what comes after a state.

      Step Functions checks the text while you type. An error keeps you from saving, a warning does
      not. Playground stores the text as you wrote it, with its layout.
    `,
    Type: `
      Standard workflows run up to a year. Step Functions keeps each execution with its events, and
      runs each state once unless you ask for a retry.

      Express workflows run up to 5 minutes. Step Functions keeps no list of their executions, so
      their history is only in CloudWatch Logs, if you turn on logging. They cannot wait for a task
      token or for the end of a job.
    `,
    Permissions: `
      Step Functions takes on the execution role to call other services for your states. The
      emulator checks the permissions of the role when a task runs: without them the execution
      fails at that state.

      A new role gets the permissions for the calls in the definition as it is when you save. When
      you add a call to another resource later, add the permission to the role in IAM.
    `,
    Logging: `
      Which events of the executions Step Functions writes to a log group: ALL for every event,
      ERROR for errors, FATAL only for errors that end an execution, OFF for none.

      The execution role needs the permission to deliver logs, or the state machine cannot be saved.
      A new role gets it.
    `,
    'Logging configuration': `
      The log level says which events of the executions Step Functions writes to the log group.
      Input and output are in the events only when the execution data is included.
    `,
    'Enable X-Ray tracing': `
      Step Functions sends a trace of each execution to AWS X-Ray. The execution role needs the
      permission to write traces. A new role gets it.

      Playground has no pages for X-Ray.
    `,
    'Publish version on creation': `
      A version is a copy of the definition and the settings that does not change any more. You can
      start it by its number, or put an alias in front of it.
    `,
    'Encrypt with customer managed key': `
      A symmetric key of AWS KMS that encrypts the definition and the data of the executions.
      Without it Step Functions uses a key that AWS owns.

      The execution role must be allowed to use the key. A new role gets this permission. An
      execution cannot run while the key is disabled or gone.
    `,
    Duration: `
      The time from the start to the end of an execution. One that still runs has none yet. For a
      redriven execution it is the time from the first start to the last end.
    `,
    'State transitions': `
      How often the execution went from one state to the next, with its start and its end. A Map or
      a loop counts a state each time. AWS bills Standard workflows by this number.
    `,
    'Routing configuration': `
      An alias sends executions to one version, or splits them between two. With 90 percent for the
      first and 10 for the second, about one in ten executions runs the second version.

      Clients keep using the ARN of the alias while you move it to another version.
    `,
  },
};
