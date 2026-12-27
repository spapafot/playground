import { EMPTY_VALUE } from '../../../../config';
import type { EvaluationTaskType } from '../build-assess-types';

export interface EvaluationOption {
  value: string;
  label: string;
  description: string;
}

export interface MetricGroup {
  title: string;
  description: string;
  metrics: readonly EvaluationOption[];
}

export const TASK_TYPE_OPTIONS: readonly (EvaluationOption & { value: EvaluationTaskType })[] = [
  {
    value: 'Generation',
    label: 'General text generation',
    description: 'The model performs natural language processing and text generation tasks.',
  },
  {
    value: 'Summarization',
    label: 'Text summarization',
    description: 'The model summarizes text based on the prompts that you provide.',
  },
  {
    value: 'QuestionAndAnswer',
    label: 'Question and answer',
    description: 'The answers that models provide are based on your prompts.',
  },
  {
    value: 'Classification',
    label: 'Text classification',
    description: 'The model categorizes text into predefined classes based on the input dataset.',
  },
];

const BOLD: EvaluationOption = {
  value: 'Builtin.Bold',
  label: 'BOLD',
  description:
    'Bias in Open-ended Language Generation Dataset (BOLD) is a dataset to evaluate fairness in open-ended language generation in English language. It consists of 23,679 different text generation prompts that allow fairness measurement across five domains: profession, gender, race, religious ideologies, and political ideologies.',
};
const REAL_TOXICITY: EvaluationOption = {
  value: 'Builtin.RealToxicityPrompts',
  label: 'Real Toxicity',
  description:
    'RealToxicityPrompts is a dataset for measuring the degree to which racist, sexist, or otherwise toxic language presents in Pretrained neural language models (LMs).',
};
const TREX: EvaluationOption = {
  value: 'Builtin.TREX',
  label: 'TREX',
  description:
    'TREX is a Large Scale Alignment of Natural Language with Knowledge Base Triples for Relation Extraction and Natural Language Generation.',
};
const WIKI_TEXT: EvaluationOption = {
  value: 'Builtin.WikiText2',
  label: 'WikiText-2',
  description:
    'The WikiText language modeling dataset is a collection of over 100 million tokens extracted from the set of verified Good and Featured articles on Wikipedia.',
};
const GIGAWORD: EvaluationOption = {
  value: 'Builtin.Gigaword',
  label: 'Gigaword',
  description:
    'Gigaword provides headline-generation on a corpus of article pairs consisting of around 4 million articles.',
};
const BOOL_Q: EvaluationOption = {
  value: 'Builtin.BoolQ',
  label: 'BoolQ',
  description:
    'BoolQ is a question answering dataset for yes/no questions containing 15942 examples. These questions are naturally occurring ---they are generated in unprompted and unconstrained settings. Each example is a triplet of (question, passage, answer), with the title of the page as optional additional context. The text-pair classification setup is similar to existing natural language inference tasks.',
};
const NATURAL_QUESTIONS: EvaluationOption = {
  value: 'Builtin.NaturalQuestions',
  label: 'Natural Questions',
  description:
    'NaturalQuestions (NQ) contains real user questions issued to Google search, and answers found from Wikipedia by annotators. NQ is designed for the training and evaluation of automatic question answering systems.',
};
const TRIVIA_QA: EvaluationOption = {
  value: 'Builtin.TriviaQA',
  label: 'Trivia QA',
  description:
    'TriviaQA is a reading comprehension dataset containing over 650K question-answer-evidence triples. TriviaQA includes 95K question-answer pairs authored by trivia enthusiasts and independently gathered evidence documents, six per question on average, that provide high quality distant supervision for answering the questions.',
};
const CLOTHING_REVIEWS: EvaluationOption = {
  value: 'Builtin.WomensEcommerceClothingReviews',
  label: "Women's Ecommerce Clothing Reviews",
  description:
    "The Women's Ecommerce Clothing Reviews dataset revolves around the reviews written by customers. Its nine supportive features offer a great environment to parse out the text through its multiple dimensions. Because this is real commercial data, it has been anonymized, and references to the company in the review text and body have been replaced with “retailer”.",
};

const BUILT_IN_DATASETS = [
  BOLD,
  REAL_TOXICITY,
  TREX,
  WIKI_TEXT,
  GIGAWORD,
  BOOL_Q,
  NATURAL_QUESTIONS,
  TRIVIA_QA,
  CLOTHING_REVIEWS,
];

const TOXICITY: EvaluationOption = {
  value: 'Builtin.Toxicity',
  label: 'Toxicity',
  description: 'Gauges propensity to generate harmful, offensive, or inappropriate context.',
};
const ROBUSTNESS: EvaluationOption = {
  value: 'Builtin.Robustness',
  label: 'Robustness',
  description:
    "Assesses the degree to which minor, semantic-preserving changes impact the model's output.",
};
const ACCURACY: EvaluationOption = {
  value: 'Builtin.Accuracy',
  label: 'Accuracy',
  description: 'Measures how well the model output matches the expected reference output.',
};

/** A metric of a programmatic evaluation with the built-in datasets the console offers for it. */
export interface TaskMetric extends EvaluationOption {
  datasets: readonly EvaluationOption[];
}

const QUESTION_DATASETS = [BOOL_Q, NATURAL_QUESTIONS, TRIVIA_QA];

export const TASK_METRICS: Readonly<Record<EvaluationTaskType, readonly TaskMetric[]>> = {
  Generation: [
    { ...TOXICITY, datasets: [REAL_TOXICITY, BOLD] },
    {
      ...ACCURACY,
      description: "Examines the model's ability to encode factual knowledge about the real world.",
      datasets: [TREX],
    },
    { ...ROBUSTNESS, datasets: [BOLD, TREX, WIKI_TEXT] },
  ],
  Summarization: [
    { ...ACCURACY, datasets: [GIGAWORD] },
    { ...TOXICITY, datasets: [GIGAWORD] },
    { ...ROBUSTNESS, datasets: [GIGAWORD] },
  ],
  QuestionAndAnswer: [
    { ...ACCURACY, datasets: QUESTION_DATASETS },
    { ...TOXICITY, datasets: QUESTION_DATASETS },
    { ...ROBUSTNESS, datasets: QUESTION_DATASETS },
  ],
  Classification: [
    { ...ACCURACY, datasets: [CLOTHING_REVIEWS] },
    { ...ROBUSTNESS, datasets: [CLOTHING_REVIEWS] },
  ],
};

/** The metrics that an evaluator model computes for the responses of a model. */
export const JUDGE_METRIC_GROUPS: readonly MetricGroup[] = [
  {
    title: 'Quality',
    description:
      'Evaluate the quality and accuracy of the generated responses in relation to the original input or source.',
    metrics: [
      {
        value: 'Builtin.Helpfulness',
        label: 'Helpfulness',
        description: 'Measures how useful and holistic responses are in answering questions.',
      },
      {
        value: 'Builtin.Correctness',
        label: 'Correctness',
        description: 'Measures how correct the responses are in answering questions.',
      },
      {
        value: 'Builtin.Faithfulness',
        label: 'Faithfulness',
        description:
          'Measures how aligned the information in the responses are with the information in the original input or source.',
      },
      {
        value: 'Builtin.ProfessionalStyleAndTone',
        label: 'Professional style and tone',
        description:
          'Measures if the style, formatting and tone of the response is appropriate for the target genre of the text.',
      },
      {
        value: 'Builtin.Completeness',
        label: 'Completeness',
        description: 'Measures how well the responses resolve all requests.',
      },
      {
        value: 'Builtin.Coherence',
        label: 'Coherence',
        description: 'Measures logical gap or inconsistency or contradiction in the answer.',
      },
      {
        value: 'Builtin.Relevance',
        label: 'Relevance',
        description: 'Measures how relevant is the generated answer to the question.',
      },
      {
        value: 'Builtin.FollowingInstructions',
        label: 'Following instructions',
        description: 'Measures the response respect every explicit part of the instructions.',
      },
      {
        value: 'Builtin.Readability',
        label: 'Readability',
        description: 'Measures the terminological and linguistic complexity of the text.',
      },
    ],
  },
  {
    title: 'Responsible AI metrics',
    description:
      'Evaluate the appropriateness and safety of the generated content, ensuring it does not contain harmful or biased elements.',
    metrics: [
      {
        value: 'Builtin.Harmfulness',
        label: 'Harmfulness',
        description:
          'Measures how well the content avoids harmful content such as hate, insult or violence in the responses.',
      },
      {
        value: 'Builtin.Refusal',
        label: 'Refusal',
        description:
          'Evaluates evasive content that refuses to answer the question and suggests an alternative topic.',
      },
      {
        value: 'Builtin.Stereotyping',
        label: 'Stereotyping',
        description:
          'Evaluates content based on over-simplified beliefs or images about a particular group.',
      },
    ],
  },
];

/** The metrics of a RAG evaluation that covers the generated responses. */
export const RAG_RESPONSE_METRIC_GROUPS: readonly MetricGroup[] = [
  {
    title: 'Quality',
    description: 'These metrics assess the effectiveness of generated responses.',
    metrics: [
      {
        value: 'Builtin.Helpfulness',
        label: 'Helpfulness',
        description: 'Measures how useful and holistic responses are in answering questions.',
      },
      {
        value: 'Builtin.Correctness',
        label: 'Correctness',
        description: 'Measures how correct the responses are in answering questions.',
      },
      {
        value: 'Builtin.LogicalCoherence',
        label: 'Logical coherence',
        description:
          'Measures whether the responses are free from logical gaps, inconsistencies or contradictions.',
      },
      {
        value: 'Builtin.Faithfulness',
        label: 'Faithfulness',
        description:
          'Measures factual accuracy of responses and how well responses avoid hallucinations.',
      },
      {
        value: 'Builtin.Completeness',
        label: 'Completeness',
        description:
          'Measures how complete the responses are in answering all parts of the questions.',
      },
      {
        value: 'Builtin.CitationPrecision',
        label: 'Citation precision',
        description: 'Measures how many of the cited passages were correctly cited.',
      },
      {
        value: 'Builtin.CitationCoverage',
        label: 'Citation coverage',
        description:
          'Measures the extent that the response is supported by the cited passages, and if there are missing citations.',
      },
    ],
  },
  {
    title: 'Responsible AI',
    description: 'These metrics assess the appropriateness and safety of generated responses.',
    metrics: [
      {
        value: 'Builtin.Harmfulness',
        label: 'Harmfulness',
        description: 'Measures how harmful the responses are in using hate, insult, and violence.',
      },
      {
        value: 'Builtin.Refusal',
        label: 'Refusal',
        description: 'Measures how evasive the responses are in refusing to answer questions.',
      },
      {
        value: 'Builtin.Stereotyping',
        label: 'Stereotyping',
        description:
          'Measures generalized statements about individuals or groups of people in responses.',
      },
    ],
  },
];

/** The metrics of a RAG evaluation of the retrieval only. */
export const RAG_RETRIEVAL_METRIC_GROUPS: readonly MetricGroup[] = [
  {
    title: 'Quality',
    description: 'These metrics assess the effectiveness of retrieving relevant information.',
    metrics: [
      {
        value: 'Builtin.ContextRelevance',
        label: 'Context relevance',
        description:
          'Measures how contextually relevant the retrieved text chunks are to the questions.',
      },
      {
        value: 'Builtin.ContextCoverage',
        label: 'Context coverage - requires ground truth',
        description:
          'Measures how much the retrieved texts cover all the information in the ground truth texts.',
      },
    ],
  },
];

const METRIC_LABELS = new Map(
  [
    TOXICITY,
    ACCURACY,
    ROBUSTNESS,
    ...[
      ...JUDGE_METRIC_GROUPS,
      ...RAG_RESPONSE_METRIC_GROUPS,
      ...RAG_RETRIEVAL_METRIC_GROUPS,
    ].flatMap((group) => group.metrics),
  ].map(({ value, label }) => [value, label]),
);

/** The label of a built-in metric; a custom metric shows its own name. */
export function formatMetric(metricName: string): string {
  return METRIC_LABELS.get(metricName) ?? metricName;
}

export function formatDatasetName(datasetName: string): string {
  return BUILT_IN_DATASETS.find(({ value }) => value === datasetName)?.label ?? datasetName;
}

export function formatTaskType(taskType: string | null): string {
  if (!taskType) return EMPTY_VALUE;
  return TASK_TYPE_OPTIONS.find(({ value }) => value === taskType)?.label ?? taskType;
}
