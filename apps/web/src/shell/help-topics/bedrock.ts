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
    'Custom models table': `
      The models that you made from a base model, and the training job of each. To see how a
      training goes, open its job.
    `,
    'Service access': `
      The job works with an IAM role, not with your own permissions. The role has to let Amazon
      Bedrock read the input in Amazon S3 and write the results there.
    `,
    Hyperparameters: `
      Settings of the training itself, such as how many times it goes through the data and how large
      each step is. More passes learn the examples better, but too many make the model repeat them.
    `,
    'KMS key selection': `
      The custom model is always encrypted. Without a choice, AWS uses a key of its own. With your
      own AWS KMS key you decide who may use the model, and you can take that back.
    `,
    'Teacher model - Student model details': `
      In a distillation, a large model (the teacher) answers your prompts, and a smaller model (the
      student) learns from the answers. The student is then faster and costs less for this kind of
      task.
    `,
    'Max response length': `
      The most tokens that the teacher model may use for one answer. Longer answers teach the
      student more, but cost more to make.
    `,
    'Distillation input dataset': `
      A JSONL file in Amazon S3 with prompts of your use case, one in each line. You can add answers
      of your own as examples for the teacher model.
    `,
    'Cross-Region inference': `
      The guardrail may send its checks to other Regions, so that it can handle more requests at the
      same time. A guardrail profile says which Regions. The Standard tier needs it.
    `,
    'RAG evaluation': `
      Rates a knowledge base: whether it finds the right passages, and whether the answers made from
      them are correct and complete. Another model is the judge.
    `,
    'Model selector': `
      The model whose answers are rated. It answers every prompt of the data set.
    `,
    'Inference source': `
      Where the answers to rate come from. A model on Amazon Bedrock can write them during the job,
      or you bring answers from another system in the data set.
    `,
    'Task type': `
      What the model has to do with the prompts, such as writing text, making a summary, answering
      questions or sorting texts. It decides which metrics and data sets you can choose.
    `,
    'Metrics and datasets': `
      A metric says what is rated, such as accuracy, robustness or toxicity. Each one uses a data
      set of Amazon Bedrock or your own JSONL file in a bucket.
    `,
    'Custom metrics': `
      Metrics in your own words: an instruction for the evaluator model that says what a good answer
      is, and a scale for the score.
    `,
    'Evaluation results': `
      The folder in Amazon S3 to which the job writes the score of each answer. The IAM role of the
      job needs permission to write there.
    `,
    'Amazon Bedrock IAM role - Permissions': `
      The job works with this IAM role, not with your own permissions. The role has to allow the
      models of the job, reading the data sets and writing the results.
    `,
    Libraries: `
      A library holds words that are special to your field, such as product names. Data Automation
      uses them to write speech down more accurately.
    `,
    'S3 URI': `
      The bucket, or the folder in it, with the files for the knowledge base. A file of the same
      name with .metadata.json at the end adds attributes, by which you can filter a search.
    `,
    'Parsing strategy': `
      How the text is taken out of your files. The default parser reads text only. The others also
      understand tables, charts and images, and cost more.
    `,
    'Chunking strategy': `
      Files are cut into pieces (chunks) before they are stored, and a search returns such pieces.
      Small pieces match a question more exactly, large ones keep more context. You can't change it
      later.
    `,
    'Data deletion policy': `
      What happens to the stored pieces when you delete the data source: they are deleted with it,
      or they stay in the vector store.
    `,
    'Vector store': `
      Keeps your text as rows of numbers (vectors), so that a search finds passages with a similar
      meaning. Amazon Bedrock can create one, or you choose one that you already have.
    `,
    'Vector store type': `
      The service that keeps the vectors. Amazon S3 Vectors has no server to run, and Playground can
      create it for you. For Amazon OpenSearch Serverless you need a collection that already exists.
    `,
    'Metadata filters': `
      Limits the search to documents with certain attributes, such as a department or a date. Name
      the attribute, how to compare it, and the value.
    `,
    'Generation prompt': `
      The instructions with which the model writes the response from the passages that were found.
      Bedrock has one for each model. With your own prompt you choose the tone, the length or the
      format.
    `,
    'Generation inference parameters': `
      How long the response can be, where it stops, and how freely the model chooses its words. A low
      temperature gives similar responses to the same question.
    `,
    'Orchestration prompt': `
      The instructions with which the model turns your question and the conversation so far into the
      text that is searched for.
    `,
    'Orchestration inference parameters': `
      The same parameters for the step before the search, in which the model writes the search text.
    `,
    Flows: `
      A flow connects prompts, Lambda functions, code and conditions to one process. You draw it, test
      it, and call it from your application through an alias.
    `,
    'Prompt builder': `
      Write the prompt on the left, choose the model that answers and its settings beside it, and try
      it in the test window. Save the draft before you create a version of it.
    `,
    'Prompt configurations': `
      The model that answers the prompt, and what it gets with it: inference parameters, tools, and
      the part of the prompt that is cached. Your application uses these settings with the prompt.
    `,
    'Prompt Management': `
      Keeps prompts outside your code. A prompt can have variables, a model with its settings, and
      versions, so that an application goes on using the version that you tested.
    `,
    'Provisioned Throughput': `
      Reserves capacity of a model for your account at a fixed price per hour, whether you use it or
      not. Use it when the load is high and steady.
    `,
    Settings: `
      Settings for the whole account, such as the log of all requests to models with their prompts
      and answers.
    `,
  },
};
