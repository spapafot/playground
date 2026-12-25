# Amazon Bedrock customization screen specs

Custom models (models and customization jobs) and Settings (Wave 4, area `customization`). Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side navigation, scope and emulator source scan are in `bedrock.md`; `docs/service-coverage/bedrock.md` records what is built.

## Captures

See `bedrock.md` "Captures" for how to read them. Values seen in them (account, ARNs, names) are written here as `<account>`, `<name>`, `<model arn>` and `<id>`.

| File                                       | Screen                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------- |
| `bedrock/18-custom-models.html`            | Custom models, Models tab, empty                                              |
| `admin/bedrock/02-custom-models-jobs.html` | Custom models, Jobs tab, empty, with the console's "Unknown Operation" banner |
| `bedrock/42-settings.html`                 | Settings, model invocation logging off                                        |

`bedrock/19-custom-models-jobs.html` is replaced by the later recapture. The list of models follows a saved console page of 2026-12-24, in which one table holds the models and their jobs; the two tabs of the older captures are gone.

## Playground routes

Custom model and job ARNs hold `:` and `/`, so each is one URL-encoded path segment.

| Route                                           | Page                                                | Document title segment |
| ----------------------------------------------- | --------------------------------------------------- | ---------------------- |
| `/bedrock/custom-models`                        | Custom models                                       | Custom models          |
| `/bedrock/custom-models/create-fine-tuning-job` | Create fine-tuning job (built without a capture)    | Create fine-tuning job |
| `/bedrock/custom-models/models/:modelArn`       | Custom model details (built without a capture)      | `<model id>`           |
| `/bedrock/custom-models/jobs/:jobArn`           | Customization job details (built without a capture) | `<job id>`             |
| `/bedrock/settings`                             | Settings                                            | Settings               |

The detail pages' title and last crumb show the ARN's last segment (`<id>`) until the resource has loaded; the crumb then shows its name (convention).

API routes (under `/api/bedrock`):

| Method and path                         | Operation                                                                                     |
| --------------------------------------- | --------------------------------------------------------------------------------------------- |
| `GET /custom-models`                    | ListCustomModels (every page, newest first)                                                   |
| `GET /custom-models/:modelArn`          | GetCustomModel (ARN or name)                                                                  |
| `DELETE /custom-models/:modelArn`       | DeleteCustomModel; 204                                                                        |
| `POST /custom-models/:modelArn/copy`    | CreateModelCopyJob, then GetModelCopyJob; 201                                                 |
| `GET /model-copy-jobs`                  | ListModelCopyJobs (every page)                                                                |
| `GET /customization-jobs`               | ListModelCustomizationJobs (every page, newest first)                                         |
| `GET /customization-jobs/:jobArn`       | GetModelCustomizationJob (ARN or name)                                                        |
| `POST /customization-jobs`              | CreateModelCustomizationJob `FINE_TUNING`, then Get; 201                                      |
| `POST /customization-jobs/:jobArn/stop` | StopModelCustomizationJob; 204                                                                |
| `GET /invocation-logging`               | GetModelInvocationLoggingConfiguration; `{ loggingConfig: null }` when logging is off         |
| `PUT /invocation-logging`               | PutModelInvocationLoggingConfiguration; 204. S3 locations travel as `s3://bucket/prefix` URIs |
| `DELETE /invocation-logging`            | DeleteModelInvocationLoggingConfiguration; 204                                                |
| `GET /invocation-logging/log-groups`    | CloudWatch Logs DescribeLogGroups (every page), for the log group picker                      |

All Bedrock calls use the area's `context.bedrock()` client, which rewrites the epoch-second dates of ListCustomModels, GetCustomModel and ListModelCustomizationJobs (see `bedrock.md` "Write probe").

## Shared chrome

- **Document titles:** "Custom models | Amazon Bedrock | <region>", "Settings | Amazon Bedrock | <region>". Playground names the form and detail pages (convention).
- **Breadcrumbs:** "Amazon Bedrock" > "Custom models"; "Amazon Bedrock" > "Settings". Detail pages: "Custom models" > `<model name>` or `<job name>`. The form: "Custom models" > "Create fine-tuning job" (convention).
- **Side nav:** "Custom models" under **Tune**, "Settings" under **Configure and learn** (see `bedrock.md`).

## Custom models

### Page header

- h1 "Custom models" with "Info". No header actions.
- Description: "Customize models using available customization processes. Access and manage custom models based on your region's capabilities."
- A dismissible info flash above the header: "Starting October 7th, 2025, you will no longer be able to access Continued pre-training in Bedrock. You can continue to use continued pre-training for Amazon Nova models on Amazon SageMaker." with a "Learn more" button. Playground shows it as a dismissible info alert above the page header, without "Learn more" (its target is not in the capture).
- A second flash "Introducing Reinforcement fine-tuning" is left out: the emulator refuses that type.

### Customization techniques

An expandable container, open at first, with one column per technique. Each has a title, a description, "How it works" and its steps.

| Title                               | Description                                                                                                  | Steps                                              |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------ | -------------------------------------------------- |
| "Reinforcement fine-tuning - _new_" | Left out                                                                                                     | -                                                  |
| "Supervised fine-tuning"            | "Adapts pre-trained models to specific tasks using labeled data to improve performance in specific domains." | "Step 1 - Choose model", "Step 2 - Add input data" |

### Models

One table of the models and the jobs that made them.

- Header "Models" with "Info" and a counter; description "View all your custom models together in one unified table. Each model shows its training job, with easy setup for deployment and throughput." Playground ends it after "its training job": it has no deployment and no throughput for custom models.
- Actions: refresh, "Stop Job", "Setup inference" (left out), "Actions" (its items are not captured), "Create" (a primary menu: "Reinforcement fine tuning job - new", left out, "Supervised fine-tuning job", "Distillation job").
- Filter placeholder "Find model"; pagination; a selection column.
- Columns: "Custom model name", "Model Status", "Job name", "Job status", "Creation time (UTC-07:00)" (the browser's offset), "Customized model", "Type", "Inference set up" and "Share status" (the last two left out).
- Empty state: "No models" / "Create your first model to get started." with a "Create" menu.
- A second table "Models shared with you" with "Copy" is left out: the emulator has one account.

Playground (conventions, the captured table is empty):

- One row per customization job and per copy job, joined with the model it made, and one per model that no job names. A row without a model (the job still runs, has failed, or the model was deleted) shows the name as plain text and "-" as the model's status.
- "Custom model name" links to the model, "Job name" to the customization job. A copy has no job name.
- Job statuses: "In progress", "Completed", "Failed", "Stopping", "Stopped"; a running copy is "Copying". Types: "Supervised fine-tuning", "Copy".
- "Stop Job" is enabled for a customization job that is "In progress". "Actions" holds "Copy" (for an "Active" model) and "Delete" (for a row with a model).
- The list refreshes by itself while a job or a copy runs. Jobs can't be deleted: Bedrock has no operation for it.

### Copy model

Built without a capture, from the AWS user guide: a dialog "Copy model" with "Model name" (constraint "Up to 63 letters, numbers, hyphens and underscores. Start with a letter or number; use one hyphen or underscore at a time."), the checkbox "KMS key selection" that shows "Choose an AWS KMS key" ("This key will be used for model encryption instead of the default key.", texts of the fine-tuning form), and "Copy model". On success: flash "Copying `<name>` to `<new name>`.". The guide's "Destination Region" and tags are left out: Playground has one Region, and the emulator answers no tags for custom models. The guide names the running status "Copying".

## Create fine-tuning job

Built without a capture (the console's fine-tune form was not opened). Header "Create fine-tuning job", description "Customize a model with your own labeled data to improve its performance on specific tasks." (convention). Containers:

- **Model details:** "Source model" (the shared "Select model" modal, listing only models whose catalog entry lists `FINE_TUNING`, on-demand only); "Fine-tuned model name" (placeholder "Enter a model name"; constraint "Up to 63 letters, numbers, hyphens and underscores. Start with a letter or number; use one hyphen or underscore at a time.").
- **Job configuration:** "Job name" (placeholder "Enter a job name"; constraint "Up to 63 letters, numbers, hyphens, plus signs and periods. Start with a letter or number.").
- **Input data:** "Training data" (S3 URI, placeholder `s3://bucket/path-to-training-data.jsonl`); "Validation data - optional".
- **Hyperparameters:** description "Leave a field empty to use the model's default."; in three columns "Epochs - optional", "Batch size - optional" (whole numbers from 1), "Learning rate - optional" (a positive number such as 0.00001 or 1e-5). Sent as `epochCount`, `batchSize`, `learningRate`: the hyperparameters the emulator's fine-tunable models (Nova, Llama 3.1 8B, Titan, Cohere Command) share. `learningRateMultiplier` is a Claude 3 Haiku hyperparameter and that model cannot be fine-tuned in the emulator catalog.
- **Output data:** "S3 location".
- **Service access:** the shared service role field ("Create and use a new service role", suggested name `AmazonBedrockExecutionRoleForCustomization_<suffix>`, or "Use an existing service role").
- Footer: "Cancel", "Create fine-tuning job". On success: flash "Fine-tuning job `<name>` created." and the job's page. A new service role is created before the job; when the job is then refused (a duplicate name, say), the form switches to that role as an existing one, so a retry does not create it again.

## Custom model details

Built without a capture. h1 the model name; actions "Copy" (for an "Active" model) and "Delete". Containers (convention):

- **Model details:** "Model name", "Model ARN" (copy), "Status", "Base model" (catalog name), "Customization type", "Creation time", "KMS key" ("AWS owned key" without one), "Job" (link to the job). A copy shows "Copied from" (link to the source model) in the place of "Job", and neither of the next two containers: Bedrock returns no data and no hyperparameters for it.
- **Data:** "Training data", "Validation data", "Output data" (S3 URIs with copy).
- **Hyperparameters:** one value per hyperparameter, known ones first ("Epochs", "Batch size", "Learning rate", "Learning rate warmup steps", ...), other keys by name; "No hyperparameters." when there are none.
- There is no "Open in playground": Converse refuses custom models (404).
- **Delete:** a typed confirmation, title "Delete custom model?", text "Deleting `<name>` permanently removes the custom model. Its customization job stays listed. You can't undo this action.", field 'To confirm deletion, type "delete" in the field.', button "Delete". On success: flash "Custom model `<name>` deleted." and the list.

## Customization job details

Built without a capture. h1 the job name; action "Stop job" while the job is "In progress" (a plain confirmation "Stop job `<name>`?" / "The job stops training. You can't restart a stopped job." / "Stop job"; flash "Stopping customization job `<name>`."). The page refreshes by itself while the job runs. A failed job shows its failure message in a red alert "The job failed". Containers (convention):

- **Job details:** "Job name", "Job ARN" (copy), "Status", "Job type", "Source model", "Custom model name" (link once completed), "Service role", "Creation time", "Last modified time", "End time".
- **Data** and **Hyperparameters:** as on the model page.

## Settings

### Page header

- h1 "Settings" with "Info". No description.

### Model permissions

- Container header "Model permissions - _new_" with the action "Manage IAM policies" (a link button to the IAM console, opens in a new tab).
- Text: "This setting is configured at the account level. Access to all serverless models are enabled by default. You can manage model access permissions by creating IAM policies and Service Control Policies." ("IAM policies" links to the AWS documentation, "Service Control Policies" to an AWS blog post.)

Playground: "Manage IAM policies" and "IAM policies" open Playground's IAM policies page (`/iam/policies`); "Service Control Policies" is plain text (Playground has no Organizations).

### Model invocation logging

- Container header "Model invocation logging"; text "This is a region-specific setting. Use model invocation logging to collect metadata, requests, and responses for all model invocations in your account. This setting doesn't apply to Knowledge Bases. Enable CloudWatch logs for individual Knowledge Bases on the Knowledge Base page." ("Knowledge Base" links to the Knowledge Bases page.)
- Toggle "Model invocation logging" with the description "Enabling model invocation logging will start publishing invocation logs." (off in the capture).
- Footer button "Save settings" (primary, disabled until something changes).

With the toggle on (built without a capture, from the console's documented fields):

- "Select the data types to include with logs": checkboxes "Text", "Image", "Embedding", "Video" (all on by default).
- "Select the logging destinations": "S3 only", "CloudWatch Logs only", "Both S3 and CloudWatch Logs".
- S3: "S3 location" (S3 URI, placeholder `s3://bucket/prefix`, "Browse S3").
- CloudWatch Logs: "Log group name" (a select of the emulator's log groups; "No log groups" with a link to CloudWatch Logs when there are none), "Choose a method to authorize Bedrock" (the shared service role field, suggested name `AmazonBedrockLoggingRole_<suffix>`; label by convention), "S3 bucket for large data delivery - optional" (S3 URI).
- "Save settings" saves (PutModelInvocationLoggingConfiguration) and flashes "Model invocation logging settings saved."; with the toggle turned off it deletes the configuration and flashes "Model invocation logging turned off.". The form then shows the saved state. An audio flag set outside Playground is kept as it is. A new role is created before the save (the emulator checks that it exists). Only what the user changed is saved: the S3 location, the CloudWatch Logs destination and each data type are applied to the current configuration on their own. When logging was turned on or off elsewhere meanwhile, the CloudWatch Logs destination was changed on both sides, or no destination would be left, the save is refused and an alert names what is stored now; saving again replaces it. Any other failure shows above the button.

## Built without a capture

The list with models, the fine-tuning job form, both detail pages, the copy, delete and stop dialogs, the Settings fields behind the logging toggle, and the refresh buttons.

## Left out

| Console item                                                        | Why                                                                                                                                                                                       |
| ------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Setup inference" (Provisioned Throughput, custom model deployment) | Provisioned Throughput is excluded by decision; `UpdateCustomModelDeployment` and `DeleteCustomModelDeployment` are stubs, so a deployment could never be removed (`bedrock.md` "Scope"). |
| Distillation jobs                                                   | Not in the captures; a distillation job needs a teacher model and invocation logs or prompts that the emulator does not validate.                                                         |
| Continued pre-training jobs                                         | The console's own banner retires them; the emulator refuses `CONTINUED_PRE_TRAINING` on Nova.                                                                                             |
| Import a model (`CreateCustomModel`), Imported models               | `CreateCustomModel` from S3 answers "S3 URI not supported"; `ListImportedModels` is a stub.                                                                                               |
| Tags on custom models and jobs                                      | `jobTags` and `customModelTags` are accepted, but `ListTagsForResource` answers 404 for custom models and customization jobs, so tags could never be shown.                               |
| Training and validation metrics                                     | The emulator returns none.                                                                                                                                                                |
| KMS encryption and VPC settings of the fine-tuning form             | Not modelled by the emulator.                                                                                                                                                             |
| "Learn more" on the continued pre-training banner                   | Its target is not in the capture.                                                                                                                                                         |
| Data retention (`PutAccountDataRetention`)                          | Works, but is not in the console's Settings capture.                                                                                                                                      |
| "Open in playground" for a custom model                             | Converse refuses custom model ARNs (404).                                                                                                                                                 |

## Emulator behaviour

From the write probe (`bedrock.md` "Write probe") and while building:

- Fine-tuning works on the base models whose catalog entry lists `FINE_TUNING` (Nova Micro, Lite and Pro, Titan Multimodal Embeddings, Cohere Command and Command Light, Llama 3.1 8B Instruct). Others answer 400 "The provided model identifier is invalid".
- A job is "InProgress" for about half a second, then "Completed", and its custom model appears "Active". `GetModelCustomizationJob` already returns `outputModelArn` while the job runs, before the model exists; Playground links to the model only once the job has completed.
- The training data object is not read or checked; hyperparameters are not validated (any key and value is accepted).
- Stopping a job that has finished answers 400 `ValidationException` "model customization job `<job arn>` is Completed and is no longer active".
- Get and Delete take the ARN or the name; deleting a custom model leaves its job listed, still pointing at the deleted model.
- A copy job takes about three seconds. It names its target model from the start, but the model is listed, and Get finds it, only once the job has completed. A name in use answers 400 "targetModelName `<name>` is already used by a custom model in this account".
- A copied model has the type `IMPORTED`, the source model's ARN as `baseModelArn` and the copy job's ARN as `jobArn`, without `jobName`. It stays when its source is deleted. Copy jobs stay listed like customization jobs.
- `ListCustomModels` answers `baseModelName` with the model id (`amazon.nova-micro-v1:0`).
- Jobs cannot be deleted (no API), so test jobs stay listed until the emulator restarts.
- Invocation logging with CloudWatch Logs needs a log group and a role that both exist: a missing log group or an unknown role answers 400 "Failed to validate permissions for log group: `<name>`, with role: `<role arn>`". The S3 bucket is not checked (not even its name). `roleArn` is required with a CloudWatch destination, and `bucketName` with an S3 one.
- Get answers `{}` when logging is off, and lists only the data type flags that are on.
