import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/Welcome.html',
  topics: {
    'Specify template': `
      A template is a JSON or YAML text with a Resources section. It can also have parameters,
      outputs and conditions.

      The Amazon S3 URL is the object URL of the template, for example
      https://my-bucket.s3.us-east-1.amazonaws.com/template.yaml. An address that begins with s3://
      does not work.

      A file of up to 51,200 bytes goes to CloudFormation directly. Playground stores a larger one in
      a private bucket in Amazon S3 first.
    `,
  },
};
