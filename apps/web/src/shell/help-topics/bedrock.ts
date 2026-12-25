import type { ServiceHelp } from '../topic-help';

export const help: ServiceHelp = {
  documentationUrl: 'https://docs.aws.amazon.com/bedrock/latest/userguide/what-is-bedrock.html',
  topics: {
    Overview: `
      Amazon Bedrock offers models of several companies through one API, with tools to test, adapt
      and protect them. You pay for what you use and do not run servers.
    `,
    Projects: `
      A project groups the work and the permissions of a team or an application.
    `,
    'Custom models': `
      A custom model is a copy of a base model that learned from your data. Fine-tuning uses
      examples of prompts and answers. The base model does not change, and the custom model is
      only for your account.
    `,
    'Create fine-tuning job': `
      Fine-tuning teaches a copy of a base model with examples of prompts and answers from a JSONL
      file in Amazon S3. The hyperparameters set how long and how fast it learns.
    `,
    'Inference profiles': `
      An inference profile names a model and the Regions to which requests may go. Use one to spread
      the load over Regions, or to see the cost of an application.
    `,
    'System-defined inference profiles': `
      Profiles that AWS keeps ready. They send a request to one of several Regions, so that a model
      can answer more requests at the same time.
    `,
    'Application inference profiles': `
      Profiles of your own. Give each application one with tags, and you see its use and its cost
      apart from the others.
    `,
    'Create application inference profile': `
      Copy it from a model or from a system-defined profile, and add tags to follow the cost. Your
      application then uses the ARN of the profile instead of the model ID.
    `,
    'Prompt Routers': `
      A prompt router sends each prompt to one of two models of the same family. Simple prompts go
      to the cheaper one, as long as the expected quality is good enough.
    `,
    'Configured prompt routers': `
      Routers of your own, with the models and the difference in quality that you accept.
    `,
    'Batch inference': `
      Processes many prompts from a file and writes the answers to a bucket. The answers
      come later than with single requests, so use it for work that can wait.
    `,
    'Create batch inference job': `
      Choose the model, the JSONL file with the prompts, the place for the answers and an IAM role
      that may read and write there.
    `,
    'Input data': `
      The files in Amazon S3 that the job reads. The service role needs permission to read them.
    `,
    'Output data': `
      The place in Amazon S3 to which the job writes its results. The service role needs permission
      to write there.
    `,
    Evaluations: `
      An evaluation compares how well models or knowledge bases answer, with metrics, with another
      model as the judge or with people.
    `,
    'Model evaluation': `
      Runs a data set of prompts through a model and rates the answers, for example for accuracy,
      robustness and harmful content.
    `,
    'Create automatic evaluation': `
      Choose the model, the kind of task, the metrics and the data set. Amazon Bedrock has data sets
      of its own, or you use a JSONL file in a bucket.
    `,
    'Data Automation': `
      Turns documents, images, audio and video into structured data, such as fields, summaries and
      transcripts.
    `,
    'Custom output setup': `
      A blueprint names the fields that you want from a file, in words. Use one from the catalog or
      write your own.
    `,
    Tokenizer: `
      Models read text as tokens, which are words or parts of words. Prices and limits count tokens.
      The tokenizer shows how many a text has.
    `,
    Settings: `
      Settings for the whole account, such as the log of all requests to models with their prompts
      and answers.
    `,
  },
};
