# Amazon Bedrock: Evaluations

Evaluation jobs: the metrics of a model or of a knowledge base over a set of prompts. See `bedrock.md` for the shared chrome, side navigation, scope and the service-wide emulator behaviour. Labels are verbatim from the console unless marked "(convention)".

## Captures

Saved console pages of 2026-11-20 (the Models tab, empty), 2026-12-24 (the tabs with their Create menus, and the create forms in several states) and 2026-12-28 (the Models tab with a completed job, the programmatic form with an own dataset, the page of that job with its inference configuration, and the delete dialog). Values seen in them are written here as `<account id>`, `<name>` and `<id>`.

Not captured: the page of a job with an evaluator model, of a RAG job and of a job that has not completed, the stop dialog and Compare.

## Playground routes

| Route                                               | Page                                            | Document title                                   |
| --------------------------------------------------- | ----------------------------------------------- | ------------------------------------------------ |
| `/bedrock/evaluations` (`?tab=models`, `rag`)       | Evaluations                                     | Evaluation Jobs List                             |
| `/bedrock/evaluations/create`                       | Create automatic evaluation                     | Create automatic evaluation                      |
| `/bedrock/evaluations/create-judge`                 | Create automatic evaluation with LLM as a judge | Create automatic evaluation using LLM as a judge |
| `/bedrock/evaluations/create-rag`                   | Create automatic evaluation: RAG                | Create automatic RAG evaluation                  |
| `/bedrock/evaluations/compare` (`?job=<arn>` twice) | Compare evaluations                             | Compare evaluations                              |
| `/bedrock/evaluations/:jobArn`                      | Evaluation job details                          | `<job id>`                                       |

## API

Under `/api/bedrock`.

| Route                                   | Operation                                                                                                                                                                                                |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `GET /evaluation-jobs?applicationType=` | ListEvaluationJobs, every page, newest first: the jobs of `ModelEvaluation` (default) or `RagEvaluation`. A job without a type counts as RAG when it names a Knowledge Base or responses of a RAG system |
| `POST /evaluation-jobs`                 | CreateEvaluationJob (automated) with a `source` and one to five `datasets`, then Get; 201                                                                                                                |
| `GET /evaluation-jobs/:arn`             | GetEvaluationJob                                                                                                                                                                                         |
| `POST /evaluation-jobs/:arn/stop`       | StopEvaluationJob; 204                                                                                                                                                                                   |
| `POST /evaluation-jobs/batch-delete`    | BatchDeleteEvaluationJob; 200 with the deleted jobs and the per-job errors                                                                                                                               |
| `GET`, `PUT /evaluation-jobs/:arn/tags` | ListTagsForResource; TagResource and UntagResource                                                                                                                                                       |

`source` is a model, a knowledge base, or a name for your own responses in the dataset; the API derives the application type from it.

## Evaluations

- Document title "Evaluation Jobs List | AmazonBedrock | <region>" (sic); Playground writes "Amazon Bedrock".
- h1 "Evaluations" with "Info".
- Tabs "Models" and "RAG".

### Models tab

- h2 "Model evaluation" with "Info", description "Create and review model evaluation jobs".
- Expandable container "How it works" (expanded), two cards:
  - h3 "Automatic": "The automatic approach offers 2 options for evaluation:" with the bullets "**Programmatic**: Evaluate performances using just the model and metrics you select." and "**LLM as a judge**: A pre-trained model evaluates your model's responses using metrics you've selected." Button dropdown "Create" with "Automatic: Programmatic" and "Automatic: LLM as a judge".
  - h3 "Human": "The human approach offers 2 options for evaluation:" with "**AWS Managed work team**: ..." and "**Bring your own work team**: ...". Button "Create". **Left out.**
  - Playground keeps the Automatic card only.
- Table "Model evaluations" (no counter), multi selection. Actions "Compare", "Stop", "Delete", "Create" (primary button dropdown: "Automatic: Programmatic", "Automatic: LLM as a judge", "Human: AWS Managed work team", "Human: Bring your own work team"). Description "Assess the performance or effectiveness of your model." Filter placeholder "Find evaluation". Columns "Evaluation name" (link), "Creation time (GMT)" (`Fri, 20 Nov 2026 19:50:47`), "Status", "Inference source" (link), "Evaluation type", all sortable, newest first. Empty state "No model evaluations" / "No model evaluations to display" (no button).
- Playground: refresh first, "Create" without the human evaluations. "Compare" is enabled for exactly two completed jobs (convention), "Stop" when every selected job is in progress, "Delete" when every selected job has finished (the emulator refuses to delete a running job). The list refreshes every 3 seconds while a job runs.
- "Evaluation type": "Automatic: Programmatic", and by convention "Automatic: LLM as a judge" (a job with evaluator models) or "Human". "Inference source" is the model id, with a link to the model in the catalog; an inference profile and the name of your own responses have no link.

### Delete dialog

- Large dialog "Delete evaluations": "Are you sure you want to delete the following **1** jobs?" (sic, the same text for one job), without a word to type.
- Table "Delete request for the following evaluation jobs:", "Delete action once performed cannot be undone.", with the columns of the list.
- "Deleted resources", a warning: "The evaluation job and all of its settings and its place on the Console evaluation jobs table."
- "Retained resources", a green box with the bullets "Data in your Amazon S3 buckets", "Any logs and events that were created under your AWS account" and "Your IAM roles".
- "Cancel", "Delete evaluations". Success (convention): "Evaluation job <name> deleted." or "<n> evaluation jobs deleted."; a job that Bedrock refuses to delete gets its own error.

The stop dialog is built without a capture: "Stop evaluation job <name>?".

### RAG tab

- Blue banner "Introducing RAG evaluation" (left out).
- h2 "RAG evaluation" with "Info", description "Dive into the details of retrieval-augmented generation (RAG) system performance using metrics such as context relevance, correctness, completeness, and more. Define metric criteria and use LLMs to evaluate your RAG system, whether it's your own custom system or built on Amazon Bedrock Knowledge Bases."
- "How it works", one card "Automatic": "**LLM as a judge**: Use LLMs to evaluate your RAG systems using metrics such as context relevance, correctness, completeness, and more. Optionally, you can compare up to 2 evaluations." and the button "Create". Playground leaves the last sentence and the "Compare" button of the table out: these jobs get no results in the emulator.
- Table "RAG evaluations", description "Assess the performance or effectiveness of your Knowledge Base.", placeholder "Find evaluations", the actions and columns of the Models tab, "Create" as a plain button. Empty state "No RAG evaluations" / "No RAG evaluations to display".
- "Inference source" (convention) is the name of the knowledge base, or the name of your own responses.

## Create automatic evaluation

Document title "Create Automated Evaluation | Model Evaluation" (Playground uses the breadcrumb's name). Breadcrumbs "Amazon Bedrock" > "Evaluations" > "Create automatic evaluation". h1 "Create automatic evaluation" with "Info", description "Choose a model you want to evaluate, and select the task you want the model to perform. For each task, you can choose metrics to evaluate the model's performance."

1. Container "Model evaluation details":
   - "Evaluation name", description "Name must be unique within your account's AWS region.", constraint "Valid characters are a-z (lowercase), 0-9, and - (hyphen). The name can have up to 50 characters.", prefilled `evaluation-job-quick-start-<YYYYMMDDHHMMSS in UTC>`.
   - "Description - _optional_", placeholder "Provide a description", constraint "The description can have up to 200 characters."
   - Expandable footer "Tags - optional" (closed at first): "Key" (placeholder "Enter key"), "Value - _optional_" ("Enter value"), "Remove", "Add tag". Playground uses its shared tags editor, which starts without a row.
2. Container "Model selector" with "Info", description "Choose the model you want to evaluate. To change the hyperparameters of the model, choose model access" (Playground stops after the first sentence: it has no model access page). Button "Select model". A chosen model shows "Inference configuration: Default" with "Update inference configurations" (left out).
3. Container "Task type" with "Info", description "Choose a Model Evaluation task type to define the model evaluation criteria." Field "Task type", tiles in two columns:

   | Tile                    | Description                                                                    |
   | ----------------------- | ------------------------------------------------------------------------------ |
   | General text generation | The model performs natural language processing and text generation tasks.      |
   | Text summarization      | The model summarizes text based on the prompts that you provide.               |
   | Question and answer     | The answers that models provide are based on your prompts.                     |
   | Text classification     | The model categorizes text into predefined classes based on the input dataset. |

4. Container "Metrics and datasets" with "Info", description "Choose the metrics and datasets for evaluating the model's performance." One block per metric, every metric of the task from the start: select "Metric" (label and description) with "Remove", then "Choose a prompt dataset" with the radio buttons "Available built-in datasets" and "Use your own prompt dataset" ("This is the S3 bucket where your prompt dataset is stored."; field "S3 URI" with "View", left out, and "Browse S3"), or the built-in datasets of the metric as checkboxes, all checked, each with its description. Another task replaces the blocks. "Add metric" shows while a metric of the task has no block.

   | Task                    | Metric     | Built-in datasets                   |
   | ----------------------- | ---------- | ----------------------------------- |
   | General text generation | Toxicity   | Real Toxicity, BOLD                 |
   | General text generation | Accuracy   | TREX                                |
   | General text generation | Robustness | BOLD, TREX, WikiText-2              |
   | Text summarization      | Accuracy   | Gigaword                            |
   | Text summarization      | Toxicity   | Gigaword                            |
   | Text summarization      | Robustness | Gigaword                            |
   | Question and answer     | all three  | BoolQ, Natural Questions, Trivia QA |
   | Text classification     | Accuracy   | Women's Ecommerce Clothing Reviews  |
   | Text classification     | Robustness | Women's Ecommerce Clothing Reviews  |

   The texts of the metrics and datasets are in `evaluation-options.ts`. Bedrock takes the metrics of each dataset, so the form groups the blocks by dataset. An own dataset gets the name of its file, because the form has no field for it; a second file with the same name gets a number, since the name is also a folder of the results.

5. Container "Evaluation results" with "Info": "Specify the S3 location", description "This is the folder in the S3 bucket where the results of the model evaluation job are stored.", "S3 URI" (placeholder `s3://output-dataset-bucket/optional-prefix`), "View" (left out), "Browse S3".
6. Container "KMS key - _Optional_": "By default your evaluation job data is encrypted with an AWS owned KMS key. If you want to use your own KMS key, choose the checkbox below. Then provide the AWS KMS key or ARN you would like to use." Checkbox "Customize encryption settings (advanced)", description "To use the default key, clear this option." Checked: the shared KMS key field.
7. Container "Amazon Bedrock IAM role - Permissions" with "Info": "IAM permissions", "To access other AWS services and resources your evaluation job needs an IAM role. Choose a role with the right permissions for your evaluation job." The console has the tiles "Create default role" and "Use another role", the text "A new role will be created named "<name>" to give your evaluation job permission to access S3 and invoke models on your behalf." and "Role name" (`Amazon-Bedrock-IAM-Role-<timestamp>`), "Maximum 64 characters. Use alphanumeric and +=,.@-\_ characters."; Playground keeps its shared service role field with that suggested name.
8. Footer "Cancel", "Create". A new role is created first and deleted again when the job is refused. Success (convention): "Evaluation job <name> created." and the job details page.

## Create automatic evaluation using LLM as a judge

Document title "Create Automated Evaluation: LLM as a judge | Model Evaluation" (Playground uses the breadcrumb's name). Breadcrumbs "Amazon Bedrock" > "Evaluations" > "Create automatic evaluation using LLM as a judge". h1 "Create automatic evaluation" with "Info", description "Choose the models for your evaluation job. The Generator model is the model that performs inference on the prompt dataset you provide. The Evaluation model is the model that will asses the responses to the prompt based on the metrics you select." (sic, Playground writes "assess").

1. Container "Model evaluation details" as in the programmatic form, with "Evaluator model" after the description: "Choose a model for automatic evaluation that generates evaluation metrics.", "Select model".
2. Container "Inference source" with "Info": "Select source", "Select Bedrock models or provide custom pre-generated inference with dataset.", two tiles:
   - "Bedrock models": "Select models provided by the Bedrock service." Then "Select model", "Choose the model you want to evaluate. If you can't find the model you're looking for, check model access" (Playground stops after the first sentence).
   - "Bring your own inference responses": "With Bring your own inference responses, you provide both the input prompt and the generated response in your input JSONL file." Then "Source name", constraint "The name can have up to 256 characters, no spaces. Valid characters are A-Z, a-z, 0-9, - (hyphen), _ (underscore) and . (period)." Playground adds the description "The name must match the modelIdentifier in your prompt dataset.", which is in AWS's user guide.
3. Container "Metrics (2/12)", description "Select metrics for evaluation. Different metrics have different cost implications." Two groups, each a checkbox (indeterminate while a part is chosen) with a counter and its metrics in two columns. "Helpfulness" and "Harmfulness" are checked. The descriptions are in `evaluation-options.ts`.
   - "Quality (1/9)": Helpfulness, Correctness, Faithfulness, Professional style and tone, Completeness, Coherence, Relevance, Following instructions, Readability.
   - "Responsible AI metrics (1/3)": Harmfulness, Refusal, Stereotyping.
4. Expandable container "Custom Metrics - _optional_" with "Info" (expanded): "Evaluator model for custom metrics", "Choose a model to compute evaluation custom metrics.", "Select model"; "Add custom metrics"; "Add up to 10 more metrics. You can also download all custom metrics entered above." ("download all" left out).
   - The rows of a custom metric have no capture. Their labels are the ones of AWS's user guide: "Metric name", "Instructions", "Output schema enabled (recommended)", "Scale type" with "Numerical" and "String", then a value and a description per rating (up to 10). "Choose metric type" with "Import JSON file" and "Use a template" is left out, so every metric is a "Custom" one.
   - The instructions must contain `{{prediction}}`; `{{prompt}}` and `{{ground_truth}}` are optional.
5. Container "Datasets" with "Info", description "Choose input and output S3 locations. Buckets must be in your current AWS region, which is **us-east-1**." Fields "Choose a prompt dataset", "This is the location in S3 where your prompt dataset is stored." (placeholder `s3://input-dataset-bucket/optional-prefix/resource.jsonl`) and "Evaluation results", "This is the folder in the S3 bucket where the results of the model evaluation job are stored." (placeholder `s3://output-result-bucket/output-folder/`).
6. Containers "Amazon Bedrock IAM role - Permissions" and "KMS key - _Optional_", in this order, as in the programmatic form.

The job gets one dataset of the task type `Generation`. The dataset names the custom metrics next to the built-in ones, as in the guide's examples.

## Create automatic RAG evaluation

Document title "Create Automated Evaluation | Knowledge Base Evaluation" (Playground uses the breadcrumb's name). Breadcrumbs "Amazon Bedrock" > "Evaluations" > "Create automatic RAG evaluation". h1 "Create automatic evaluation: RAG" (no "Info"), description "Choose a RAG system, select metrics, and relevant datasets to assess its performance."

1. Container "Evaluation details": as in the judge form, with the prefilled name `rag-evaluation-job-quick-start-<YYYYMMDDHHMMSS in UTC>`, "The description can have up to 150 characters." and "Evaluator model", "Choose a model to compute evaluation metrics."
2. Container "Inference source":
   - "Select source", "Choose Bedrock Knowledge Bases or provide custom pre-generated RAG inference with dataset.", tiles "Bedrock Knowledge Base" ("Select Knowledge Base created within Bedrock services.") and "Bring your own inference responses" ("Provide both prompts and responses you already retrieved in your input dataset.").
   - Knowledge base: "Choose a Knowledge Base", "Select a previously created Knowledge Base or create a new one by navigating to Knowledge Base page" (link).
   - Own responses: "Source name", constraint "The name can have up to 256 characters and no spaces. Valid characters: a-z, A-Z, 0-9, -(hyphen), \_(underscore) and .(period)." Playground adds "The name must match the knowledgeBaseIdentifier in your prompt dataset.", from AWS's user guide.
   - "Evaluation type", "Evaluate only the retrieval of text chunks or both retrieval and response generation (different metrics apply).", tiles "Retrieval and response generation" ("Evaluate both information retrieval from data sources and response generation using LLM model.") and "Retrieval only" ("Provide both prompts and responses you already retrieved in your input dataset.", sic).
   - Knowledge base with response generation: "Response generator model", "Choose a model for response generation for this evaluation job."
   - Knowledge base: "You can also adjust other run time **configurations** to see how they impact the Knowledge Base."
3. Container "Metrics", description "Select metrics to evaluate and assess performance. Different metrics have different cost implications. Learn more" (link left out). The groups have plain headings here. Another evaluation type replaces the metrics.
   - Response generation (2/10): "Quality (1/7)" Helpfulness (checked), Correctness, Logical coherence, Faithfulness, Completeness, Citation precision, Citation coverage; "Responsible AI (1/3)" Harmfulness (checked), Refusal, Stereotyping.
   - Retrieval only (2/2): "Quality (2/2)" Context relevance, "Context coverage - _requires ground truth_", both checked.
4. "Custom Metrics - _optional_" as in the judge form. The instructions must contain `{{prediction}}`, or `{{context}}` for retrieval only.
5. Container "Dataset and evaluation results S3 location": "Dataset for evaluation", "Choose a file in S3 that adheres to the requirements. Please check that all conversations meet the requirements. The first conversation is used to check for any errors." (placeholder `s3://input-dataset-bucket/optional-prefix/input.jsonl`); "Results for evaluation", "Specify a S3 location to store the results of the evaluation." (placeholder `s3://output-dataset-bucket/optional-prefix/`).
6. Containers "KMS key - _Optional_" and "Amazon Bedrock IAM role - Permissions", in this order.

### Configurations

Dialog "Configurations" with expandable containers and "Close". Changes count at once.

- "Search Type", "Select search type to customize query strategy.": toggle "Override default search" ("Default search chooses the best option between hybrid search and semantic search for your vector store for better accuracy."); "Choose your preferred option for searching your vector store:" with "Hybrid search (semantic & text)" ("Combines relevancy scores from semantic and text search to provide greater accuracy.") and "Semantic search only" ("Uses vector embeddings to deliver relevant results."), disabled while the toggle is off.
- "Source chunks", "Specify the max no. of source chunks to return.": "Maximum number of source chunks" (placeholder "5"), "Enter a number between 1 and 100".
- "Filters", "Apply metadata-based filters to query the Knowledge Base.": "Key" ("Enter a key"), "Operator" ("Select operator"), "Value" ("Enter a value"). Operators equals, notEquals, greaterThan, greaterThanOrEquals, lessThan, lessThanOrEquals, in, notIn, startsWith, listContains, stringContains; andAll and orAll, which group filters, are left out. Playground adds how the value gets its type.
- "Reranking", "Enables you to use a secondary reranking model to improve results relevance.", "Select model" (left out).

## Evaluation job details

h1 the job name, with "Info" in the console. A model evaluation has the description "View information and results about your model evaluation job." Playground adds the actions "Stop" while the job is in progress and "Delete" once it has finished; the console has neither here.

As in the console, which shows task types and metrics by the names of the API:

- Container "Evaluation summary": "inference task types" (sic, `QuestionAndAnswer`), "Inference task metrics (1)" (`Builtin.Accuracy`). Playground adds "Status".
- One container per metric with the metric as its title. Table: "Prompt dataset" (link to an own dataset in S3), "Value" (two decimals), "Number of prompts", "Number of responses".
  - Playground shows a score below 0.01 with its first digits, because toxicity is often that low, and "Not scored" without a score. "Prompts without a score" ("2 of 2: " and the message of the emulator) is Playground's own column, shown when a prompt has no score.
  - A running job, and one without results, has "-" in place of the numbers.
- Container "Job configuration summary": "Model", "Evaluation results location" (link to the folder of the result files), "Task type", "Inference configuration".
  - "See inference configuration" opens the dialog "Inference configuration" with the model name, "Maximum output tokens", "Stop sequences", "Temperature", "Top P" and "Close". The console also shows the model version and two guardrail rows without a proper label (left out). Playground writes "Default" for a job without parameters, which is every job made with its form. A job made elsewhere can have other parameters, such as `additionalModelRequestFields`; the dialog then shows them all as JSON.
  - Built without a capture: "Your own inference responses" (their name) or "Knowledge Base" (link), "Response generator model" ("None: retrieval only"), "Search type", "Maximum number of source chunks" and "Filters" (JSON) in place of the model; then "Evaluator model" and "Evaluator model for custom metrics".

Playground's own parts:

- Alert "The evaluation job failed" with the failure messages, above the summary.
- Alert "No results" when an ended job has no result file: "The job wrote no results to its S3 location." with the reason: "The emulator writes none for RAG evaluations.", "The emulator writes none for responses of your own." or "It was stopped."; a failed job: "The job failed and wrote no results to its S3 location."; with the bucket deleted "The S3 bucket of the results no longer exists."
- Table "Prompts of <dataset>" per dataset: "Prompt", "Response" (or the error of the model), "Ground truth", "Category", "Scores". It lists the first 200 prompts; the scores above cover all of them.
- Table "Custom metrics" when the job has any: "Metric name", "Instructions", "Rating scale".
- Container "Evaluation details": "Job ARN" (copy), "Evaluation type", "Description", "Service role", "KMS key" ("AWS owned key" without one), "Creation time", "Last modified time".
- Table "Tags" with "Manage tags".
- Refreshes every 3 seconds while the job is in progress or stopping.

## Compare evaluations (built without a capture)

- h1 "Compare evaluations", description "Compare the average scores of two evaluations, metric by metric."
- Table "Evaluations": "Evaluation name" (link), "Inference source" (the model name), "Evaluation type", "Prompt datasets" (own datasets with their S3 URI), "Creation time".
- Table "Metrics comparison", "Metrics are matched by task type and by the name of the prompt dataset.": "Metric", "Task type", "Prompt dataset", one column per evaluation under its name ("Not scored", or "-" when it does not have the metric), "Difference" (second minus first, with its sign). No colors for better or worse: a low toxicity is good, a low accuracy is not.
- Without two different jobs in the address: "Choose two evaluations".

## Left out

| Item                                          | Why                                                                            |
| --------------------------------------------- | ------------------------------------------------------------------------------ |
| Human evaluation (both kinds)                 | Needs a SageMaker flow definition and a work team the emulator does not model. |
| Custom metrics from a JSON file or a template | Neither has a capture; every metric can be entered by hand.                    |
| Filter groups and reranking of a RAG job      | The emulator runs no retrieval for a RAG job, so they change nothing.          |
| Histogram of the scores of a metric           | Every prompt gets the same fixed answer, so the scores hardly differ.          |
| Inference parameters in the create form       | The emulator answers every prompt with a fixed text, so they change nothing.   |

## Emulator behaviour

- **By ARN only:** GetEvaluationJob, StopEvaluationJob and BatchDeleteEvaluationJob refuse a bare job id (400), so Playground's routes carry the job ARN.
- **Job run:** a job is `InProgress` for about three seconds, then `Completed` or `Failed`. BatchDeleteEvaluationJob of a running job fails the whole request with 400 `ValidationException` "Evaluation job: <arn> is in status InProgress and cannot be deleted. An evaluation job can only be deleted if it has following status FAILED, COMPLETED, and STOPPED." A missing job comes back in `errors` (code 404); when every job of the request is missing, it fails with 400 "All provided evaluation jobs in the request are not supported by batch deletion. ...". Deleted jobs come back by id, not ARN; their results stay in S3.
- **Stop** of a finished job is 400 "Evaluation job: <arn> is already in a stopped state."
- **ListEvaluationJobs** answers 5 jobs per page when `maxResults` is not set; `applicationTypeEquals`, `statusEquals`, `nameContains` and sorting work. Summaries carry `modelIdentifiers`, `evaluationTaskTypes`, `jobType` and `applicationType`. A job that was made without `applicationType` has none in its summary and details, and `applicationTypeEquals` skips it. `inferenceConfigSummary` always holds both the model and the RAG part, the unused one with empty lists.
- **Names:** a second job with a name in use is 400 `ConflictException`.
- **Built-in datasets** served: `Builtin.BoolQ`, `Builtin.NaturalQuestions`, `Builtin.TriviaQA`, `Builtin.Gigaword`, `Builtin.Bold`, `Builtin.RealToxicityPrompts`, `Builtin.TREX`, `Builtin.WikiText2`, `Builtin.WomensEcommerceClothingReviews`. Any other name (`Builtin.T-REx`) is accepted on create and fails the job: "The dataset <name> is neither one of the built-in prompt datasets this emulator serves nor a dataset with a datasetLocation. ..."
- **Models:** an automatic job takes exactly one model ("an automated evaluation job supports a single model or inference profile, ..."). Its `inferenceParams` come back as they were sent. A foundation model id or ARN works; an unknown model id is accepted on create and fails the job ("The provided model identifier is invalid.").
- **RAG jobs** complete without a result file. A knowledge base or a dataset that does not exist is not noticed. A job with responses that come with the dataset writes no file either.
- **Task types:** `General`, which the examples of AWS's guide use, is refused (400).
- **Scores:** Accuracy and Toxicity are computed from the emulator's fixed answer. Robustness, every metric of an evaluator model and every custom metric come back as not scored, with a message.
- **Results:** `<output prefix>/<job name>/<job id>/models/<model id>/taskTypes/<task type>/datasets/<dataset>/<file id>_output.jsonl`, one record per prompt with the prompt, the model response and `automatedEvaluationResult.scores` per metric; metrics without a score are in `unscoredMetrics` with a message, and a prompt that got no response has an `error`. Slashes around the output prefix are dropped.
