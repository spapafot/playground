import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/waf/latest/developerguide/waf-chapter.html',
  topics: {
    'Protection packs (web ACLs)': `
      A protection pack, or web ACL, holds the rules for the web requests to your resources. AWS WAF
      checks a request against the rules in their order. The first rule that allows or blocks it
      decides, and the default action applies to a request that no rule stopped. A regional web ACL
      protects load balancers, REST APIs and user pools. One for CloudFront protects distributions and
      Amplify apps.
    `,
    'Select resources to protect': `
      The resources whose requests the web ACL checks. You can also add them later. A resource has
      only one web ACL: when it has another one already, the new one takes its place. All resources
      of a web ACL are either regional or global, and that cannot be changed later.
    `,
    'Choose initial protections': `
      AWS-managed rule groups are sets of rules that AWS keeps up to date, for example against common
      attacks or known bad addresses. Each one uses a part of the capacity of the web ACL, which is
      5000 units at most. You can start without any and add rules later.
    `,
    'Customize protection pack (web ACL)': `
      The default action is what happens to a request that no rule stopped. Allow lets it through, and
      Block refuses it, on request with your own response. CloudWatch metrics count the requests for
      the dashboard. Sampled requests keep some of them, so that you can see what the rules did.
    `,
    Summary: `
      How many requests came to the resources of the web ACL in the time range, and what AWS WAF did
      with them in the end. A rule that only counts doesn't stop a request, so its requests are also
      in one of the other numbers. The numbers come from CloudWatch and can be a minute late. The
      sampled requests at the bottom of the page show single requests of the last 3 hours.
    `,
  },
};
