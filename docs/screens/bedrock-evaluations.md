# Amazon Bedrock: Evaluations

Evaluation jobs: the metrics of a model or of a knowledge base over a set of prompts. See `bedrock.md` for the shared chrome, side navigation, scope and the service-wide emulator behaviour. Labels are verbatim from the console unless marked "(convention)".

## Captures

Saved console pages of 2026-11-20 (the Models tab, empty) and 2026-12-24 (the tabs with their Create menus, and the create forms in several states). Values seen in them are written here as `<account id>`, `<name>` and `<id>`.

Not captured: a list with jobs, a job's details page, its report and Compare.

## Playground routes

| Route                          | Page                                             | Document title              |
| ------------------------------ | ------------------------------------------------ | --------------------------- |
| `/bedrock/evaluations`         | Evaluations                                      | Evaluation Jobs List        |
| `/bedrock/evaluations/create`  | Create automatic evaluation                      | Create automatic evaluation |
| `/bedrock/evaluations/:jobArn` | Evaluation job details (built without a capture) | `<job id>`                  |

## API

Under `/api/bedrock`.

| Route                                   | Operation                                                                                      |
| --------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `GET /evaluation-jobs?applicationType=` | ListEvaluationJobs of `ModelEvaluation` (default) or `RagEvaluation`, every page, newest first |
| `POST /evaluation-jobs`                 | CreateEvaluationJob (automated) with a `source` and one to five `datasets`, then Get; 201      |
| `GET /evaluation-jobs/:arn`             | GetEvaluationJob                                                                               |
| `POST /evaluation-jobs/:arn/stop`       | StopEvaluationJob; 204                                                                         |
| `POST /evaluation-jobs/batch-delete`    | BatchDeleteEvaluationJob; 200 with the deleted jobs and the per-job errors                     |
| `GET`, `PUT /evaluation-jobs/:arn/tags` | ListTagsForResource; TagResource and UntagResource                                             |

`source` is a model, a knowledge base, or a name for your own responses in the dataset; the API derives the application type from it.

## Evaluations

- Document title "Evaluation Jobs List | AmazonBedrock | <region>" (sic); Playground writes "Amazon Bedrock".
- h1 "Evaluations" with "Info".
- Tabs "Models" and "RAG". Playground shows the Models content without the tab bar.
- h2 "Model evaluation" with "Info", description "Create and review model evaluation jobs".
- Expandable container "How it works" (expanded), two cards:
  - h3 "Automatic": "The automatic approach offers 2 options for evaluation:" with the bullets "**Programmatic**: Evaluate performances using just the model and metrics you select." and "**LLM as a judge**: A pre-trained model evaluates your model's responses using metrics you've selected." Button dropdown "Create" with "Automatic: Programmatic" and "Automatic: LLM as a judge".
  - h3 "Human": "The human approach offers 2 options for evaluation:" with "**AWS Managed work team**: ..." and "**Bring your own work team**: ...". Button "Create". **Left out.**
  - Playground keeps the Automatic card with only the Programmatic bullet (without the "2 options" sentence) and a plain "Create" button that opens the programmatic form.
- Table "Model evaluations" (no counter), multi selection. Actions "Compare", "Stop", "Delete", "Create" (primary button dropdown: "Automatic: Programmatic", "Automatic: LLM as a judge", "Human: AWS Managed work team", "Human: Bring your own work team"). Description "Assess the performance or effectiveness of your model." Filter placeholder "Find evaluation". Columns "Evaluation name", "Creation time (GMT)", "Status", "Inference source", "Evaluation type". Empty state "No model evaluations" / "No model evaluations to display" (no button).
- Playground: refresh first, "Compare" left out, "Create" is a plain primary button. "Stop" is enabled when every selected job is in progress, "Delete" when every selected job has finished (the emulator refuses to delete a running job). The list refreshes every 3 seconds while a job runs.
- "Evaluation type" (convention): "Automatic: Programmatic", "Automatic: LLM as a judge" (a job with evaluator models) or "Human"; "Inference source" is the model name (the model id when the catalog lacks it).

## Create automatic evaluation

Document title "Create Automated Evaluation | Model Evaluation" (Playground uses the breadcrumb's name). Breadcrumbs "Amazon Bedrock" > "Evaluations" > "Create automatic evaluation". h1 "Create automatic evaluation" with "Info", description "Choose a model you want to evaluate, and select the task you want the model to perform. For each task, you can choose metrics to evaluate the model's performance."

1. Container "Model evaluation details":
   - "Evaluation name", description "Name must be unique within your account's AWS region.", constraint "Valid characters are a-z (lowercase), 0-9, and - (hyphen). The name can have up to 50 characters.", prefilled `evaluation-job-quick-start-<YYYYMMDDHHMMSS in UTC>`.
   - "Description - _optional_", placeholder "Provide a description", constraint "The description can have up to 200 characters."
   - Expandable footer "Tags - optional" (expanded): "Key" (placeholder "Enter key"), "Value - _optional_" ("Enter value"), "Remove", "Add tag". Playground uses its shared tags editor, which starts without a row.
2. Container "Model selector" with "Info", description "Choose the model you want to evaluate. To change the hyperparameters of the model, choose model access" (Playground stops after the first sentence: it has no model access page). Button "Select model".
3. Container "Task type" with "Info", description "Choose a Model Evaluation task type to define the model evaluation criteria." Field "Task type", tiles in two columns:

   | Tile                    | Description                                                                    |
   | ----------------------- | ------------------------------------------------------------------------------ |
   | General text generation | The model performs natural language processing and text generation tasks.      |
   | Text summarization      | The model summarizes text based on the prompts that you provide.               |
   | Question and answer     | The answers that models provide are based on your prompts.                     |
   | Text classification     | The model categorizes text into predefined classes based on the input dataset. |

4. Container "Metrics and datasets" with "Info", description "Choose the metrics and datasets for evaluating the model's performance." One block per metric, every metric of the task from the start: select "Metric" (label and description) with "Remove", then "Choose a prompt dataset" with the radio buttons "Available built-in datasets" and "Use your own prompt dataset" ("This is the S3 bucket where your prompt dataset is stored."), then the built-in datasets of the metric as checkboxes, all checked, each with its description. Another task replaces the blocks. "Add metric" shows while a metric of the task has no block.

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
7. Container "Amazon Bedrock IAM role - Permissions" with "Info": "IAM permissions", "To access other AWS services and resources your evaluation job needs an IAM role. Choose a role with the right permissions for your evaluation job." The console has the tiles "Create default role" and "Use another role" with "Role name" (`Amazon-Bedrock-IAM-Role-<timestamp>`); Playground keeps its shared service role field with that suggested name.
8. Footer "Cancel", "Create". A new role is created first; when the job then fails, a retry uses the role that exists. Success (convention): "Evaluation job <name> created." and the job details page.

## Evaluation job details (built without a capture)

- h1 the job name; actions "Stop" while in progress, "Delete" once finished.
- Container "Evaluation details": "Evaluation name", "Job ARN" (copy), "Status", "Evaluation type", "Description", "Service role", "KMS key" ("AWS owned key" without one), "Creation time", "Last modified time", "Failure messages" (when the job failed).
- Container "Inference source": "Model" (name and id), or "Your own inference responses" (their name), or "Knowledge Base" (link), "Response generator model" ("None: retrieval only"), "Search type", "Maximum number of source chunks" and "Filters" (JSON); then "Evaluator model" and "Evaluator model for custom metrics".
- Container "Task type and metrics", one row per dataset: "Task type", "Prompt dataset" (built-in name, or the dataset name and its S3 URI), "Metrics".
- Table "Custom metrics" when the job has any: "Metric name", "Instructions", "Rating scale".
- Container "Evaluation results": "S3 URI" of the output location (copy).
- Table "Tags" with "Manage tags".
- Refreshes every 3 seconds while the job is in progress or stopping.

## Left out

| Item                            | Why                                                                            |
| ------------------------------- | ------------------------------------------------------------------------------ |
| Human evaluation (both kinds)   | Needs a SageMaker flow definition and a work team the emulator does not model. |
| Evaluation inference parameters | The emulator answers every prompt with a fixed text, so they change nothing.   |

## Emulator behaviour

- **By ARN only:** GetEvaluationJob, StopEvaluationJob and BatchDeleteEvaluationJob refuse a bare job id (400), so Playground's routes carry the job ARN.
- **Job run:** a job is `InProgress` for about three seconds, then `Completed` or `Failed`. BatchDeleteEvaluationJob of a running job fails the whole request with 400 `ValidationException` "Evaluation job: <arn> is in status InProgress and cannot be deleted. An evaluation job can only be deleted if it has following status FAILED, COMPLETED, and STOPPED." A missing job comes back in `errors` (code 404). Deleted jobs come back by id, not ARN; their results stay in S3.
- **Stop** of a finished job is 400 "Evaluation job: <arn> is already in a stopped state."
- **ListEvaluationJobs** answers 5 jobs per page when `maxResults` is not set; `applicationTypeEquals`, `statusEquals`, `nameContains` and sorting work. Summaries carry `modelIdentifiers`, `evaluationTaskTypes`, `jobType` and `applicationType`.
- **Names:** a second job with a name in use is 400 `ConflictException`.
- **Built-in datasets** served: `Builtin.BoolQ`, `Builtin.NaturalQuestions`, `Builtin.TriviaQA`, `Builtin.Gigaword`, `Builtin.Bold`, `Builtin.RealToxicityPrompts`, `Builtin.TREX`, `Builtin.WikiText2`, `Builtin.WomensEcommerceClothingReviews`. Any other name (`Builtin.T-REx`) is accepted on create and fails the job: "The dataset <name> is neither one of the built-in prompt datasets this emulator serves nor a dataset with a datasetLocation. ..."
- **Models:** a foundation model id or ARN works; an unknown model id is accepted on create and fails the job ("The provided model identifier is invalid.").
- **Scores:** Accuracy and Toxicity are computed from the emulator's fixed answer. Robustness, every metric of an evaluator model and every custom metric come back as not scored, with a message.
- **Results:** `<output prefix>/<job name>/<job id>/models/<model id>/taskTypes/<task type>/datasets/<dataset>/output.jsonl`, one record per prompt with the prompt, the model response and `automatedEvaluationResult.scores` per metric.
