import type { HelpTopics } from '../topic-help';

/** Info topics that mean the same in every service. */
export const commonTopics: HelpTopics = {
  Tags: `
    A tag is a key with an optional value that you attach to a resource. Use tags to find resources,
    to group them by application, owner or environment, and to allow or deny access to them in IAM
    policies.

    Keys are case-sensitive and unique on a resource. Keys that start with aws: belong to AWS: you
    can neither create nor change them.
  `,
  'Add tags': `
    A tag is a key with an optional value that you attach to a resource. Use tags to find resources
    and to group them by application, owner or environment.

    Keys are case-sensitive and unique on a resource. Keys that start with aws: belong to AWS.
  `,
  'Resource tags': `
    Tags are keys with optional values that you attach to a resource. Use them to find resources, to
    group them by application, owner or environment, and to control access to them in IAM policies.
  `,
  'How it works': `
    The diagram on this page shows the steps from the first resource you create to the result. Each
    step links to the page where you do it.
  `,
};
