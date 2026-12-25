import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl:
    'https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/WhatIsCloudWatch.html',
  topics: {
    Overview: `
      Shows your alarms by their state and the metrics of the services that you use, so that you can
      see problems without opening each service.
    `,
    Metrics: `
      A metric is a series of values over time, such as the CPU use of an instance. It belongs to a
      namespace and is identified by its dimensions.

      Choose metrics to draw them in the graph. A period groups the values, and a statistic such as
      Average or p99 reduces each group to one value.
    `,
    'Custom Dashboards': `
      A dashboard shows graphs, numbers, alarms and text next to each other. Use one to watch an
      application whose parts are spread over several services.
    `,
    'Log class': `
      Standard has all features. Infrequent Access costs less for incoming logs but has fewer
      features, for example no metric filters and no live tail. The class cannot be changed later.
    `,
    'Log group details': `
      A log group holds the log streams of one application or resource. The retention setting
      deletes old events. Without it, CloudWatch keeps the logs for ever.
    `,
  },
};
