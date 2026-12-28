# Amazon Bedrock customization screen specs

Custom models (models and customization jobs) and Settings (Wave 4, area `customization`). Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side navigation, scope and emulator source scan are in `bedrock.md`; `docs/service-coverage/bedrock.md` records what is built.

## Captures

See `bedrock.md` "Captures" for how to read them. Values seen in them (account, ARNs, names) are written here as `<account>`, `<name>`, `<model arn>` and `<id>`.

| File                                       | Screen                                                                        |
| ------------------------------------------ | ----------------------------------------------------------------------------- |
| `bedrock/18-custom-models.html`            | Custom models, Models tab, empty                                              |
| `admin/bedrock/02-custom-models-jobs.html` | Custom models, Jobs tab, empty, with the console's "Unknown Operation" banner |
| `bedrock/42-settings.html`                 | Settings, model invocation logging off                                        |

`bedrock/19-custom-models-jobs.html` is replaced by the later recapture. The list of models follows a saved console page of 2026-12-24, in which one table holds the models and their jobs; the two tabs of the older captures are gone. Saved console pages of 2026-12-28 add the items of "Actions" and "Create".

## Playground routes

Custom model and job ARNs hold `:` and `/`, so each is one URL-encoded path segment.

| Route                                            | Page                                                | Document title segment  |
| ------------------------------------------------ | --------------------------------------------------- | ----------------------- |
| `/bedrock/custom-models`                         | Custom models                                       | Custom models           |
| `/bedrock/custom-models/create-fine-tuning-job`  | Create Fine-tuning job                              | Create Fine-tuning job  |
| `/bedrock/custom-models/create-distillation-job` | Create Distillation job                             | Create Distillation job |
| `/bedrock/custom-models/models/:modelArn`        | Custom model details (built without a capture)      | `<model id>`            |
| `/bedrock/custom-models/jobs/:jobArn`            | Customization job details (built without a capture) | `<job id>`              |
| `/bedrock/settings`                              | Settings                                            | Settings                |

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
| `POST /customization-jobs`              | CreateModelCustomizationJob `FINE_TUNING` or `DISTILLATION`, then Get; 201                    |
| `POST /customization-jobs/:jobArn/stop` | StopModelCustomizationJob; 204                                                                |
| `GET /invocation-logging`               | GetModelInvocationLoggingConfiguration; `{ loggingConfig: null }` when logging is off         |
| `PUT /invocation-logging`               | PutModelInvocationLoggingConfiguration; 204. S3 locations travel as `s3://bucket/prefix` URIs |
| `DELETE /invocation-logging`            | DeleteModelInvocationLoggingConfiguration; 204                                                |
| `GET /invocation-logging/log-groups`    | CloudWatch Logs DescribeLogGroups (every page), for the log group picker                      |

All Bedrock calls use the area's `context.bedrock()` client, which rewrites the epoch-second dates of ListCustomModels, GetCustomModel and ListModelCustomizationJobs (see `bedrock.md` "Write probe").

## Shared chrome

- **Document titles:** "Custom models | Amazon Bedrock | <region>", "Settings | Amazon Bedrock | <region>". Playground names the form and detail pages (convention).
- **Breadcrumbs:** "Amazon Bedrock" > "Custom models"; "Amazon Bedrock" > "Settings". Detail pages: "Custom models" > `<model name>` or `<job name>`. The form: "Custom models" > "Create Fine-tuning job".
- **Side nav:** "Custom models" under **Tune**, "Settings" under **Configure and learn** (see `bedrock.md`).

## Custom models

### Page header

- h1 "Custom models" with "Info". No header actions.
- Description: "Customize models using available customization processes. Access and manage custom models based on your region's capabilities."
- A dismissible info flash above the header: "Starting October 7th, 2025, you will no longer be able to access Continued pre-training in Bedrock. You can continue to use continued pre-training for Amazon Nova models on Amazon SageMaker." with a "Learn more" button. Playground shows it as a dismissible info alert above the page header, without "Learn more" (its target is not in the capture).
- A second flash "Introducing Reinforcement fine-tuning" is left out: the emulator refuses that type.

### Customization techniques

An expandable container, open at first, with one column per technique. Each has a title, a description, "How it works" and its steps.

| Title                               | Description                                                                                                                                                | Steps                                                              |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| "Reinforcement fine-tuning - _new_" | Left out                                                                                                                                                   | -                                                                  |
| "Supervised fine-tuning"            | "Adapts pre-trained models to specific tasks using labeled data to improve performance in specific domains."                                               | "Step 1 - Choose model", "Step 2 - Add input data"                 |
| "Distillation"                      | "Creates smaller, faster models by using a large teacher model to train a specialized student model with your invocation logs or generated training data." | "Step 1 - Choose teacher/student model", "Step 2 - Add input data" |

### Models

One table of the models and the jobs that made them.

- Header "Models" with "Info" and a counter; description "View all your custom models together in one unified table. Each model shows its training job, with easy setup for deployment and throughput." Playground ends it after "its training job": it has no deployment and no throughput for custom models.
- Actions: refresh, "Stop Job", "Setup inference" (left out), "Actions" ("Open in playground" and "Share", both left out, "Copy", "Delete"), "Create" (a primary menu: "Reinforcement fine tuning job - new", left out, "Supervised fine-tuning job", "Distillation job").
- Filter placeholder "Find model"; pagination; a selection column.
- Columns: "Custom model name", "Model Status", "Job name", "Job status", "Creation time (UTC-07:00)" (the browser's offset), "Customized model", "Type", "Inference set up" and "Share status" (the last two left out).
- Empty state: "No models" / "Create your first model to get started." with a "Create" menu.
- A second table "Models shared with you" with "Copy" is left out: the emulator has one account.

Playground (conventions, the captured table is empty):

- One row per customization job and per copy job, joined with the model it made, and one per model that no job names. A row without a model (the job still runs, has failed, or the model was deleted) shows the name as plain text and "-" as the model's status.
- "Custom model name" links to the model, "Job name" to the customization job. A copy has no job name.
- Job statuses: "In progress", "Completed", "Failed", "Stopping", "Stopped"; a running copy is "Copying". Types: "Supervised fine-tuning", "Distillation", "Copy".
- "Stop Job" is enabled for a customization job that is "In progress". "Actions" holds "Copy" (for an "Active" model) and "Delete" (for a row with a model).
- The list refreshes by itself while a job or a copy runs. Jobs can't be deleted: Bedrock has no operation for it.

### Copy model

Built without a capture, from the AWS user guide: a dialog "Copy model" with "Model name" (constraint "Up to 63 letters, numbers, hyphens and underscores. Start with a letter or number; use one hyphen or underscore at a time."), the checkbox "KMS key selection" that shows "Choose an AWS KMS key" ("This key will be used for model encryption instead of the default key.", texts of the fine-tuning form), and "Copy model". On success: flash "Copying `<name>` to `<new name>`.". The guide's "Destination Region" and tags are left out: Playground has one Region, and the emulator answers no tags for custom models. The guide names the running status "Copying".

### What the emulator does not do

Both create forms, the job page and the model page show the info box "In the emulator, a customization job reads no training data, trains nothing and writes no output, and its model can't be called."

## Create Fine-tuning job

From a saved console page of 2026-12-24, before and after a model (Nova Micro) was chosen. h1 "Create Fine-tuning job" with "Info", description "Select the model you wish to fine-tune and submit your data location." Containers in this order:

- **Job configuration:** "Job name", "Enter a name to identify the training job necessary to pre-train and create a new model.", placeholder "Enter a name here", filled in with `fine-tuning-job-<8 hex digits>`. Constraint "Maximum of 63 alphanumeric characters. Cannot include hyphens (-) and spaces. Must be unique within your account in AWS Region.": the console contradicts it with the hyphens of its own name, so Playground shows Bedrock's rule: "Up to 63 letters, numbers, hyphens, plus signs and periods. Start with a letter or number." "Tags - optional" is left out.
- **Model details:**
  - "Source model", "Choose from a list of models that you wish to customize with using your own data." The shared "Select model" dialog without "3. Inference", listing only models whose catalog entry lists `FINE_TUNING`.
  - "Fine-tuned model name", "Enter a name to identify the new fine-tuned model.", filled in with `fine-tuned-model-<8 hex digits>`; the same wrong constraint in the console, Playground: "Up to 63 letters, numbers, hyphens and underscores. Start with a letter or number; use one hyphen or underscore at a time."
  - Checkbox "KMS key selection" with "Info". Checked, it shows "Choose an AWS KMS key", "This key will be used for model encryption instead of the default key."
  - "Tags - optional" is left out.
- **Hyperparameters** with "Info": "Select a source model to display hyperparameters" before a model is chosen, then its fields (below).
- **Input data** with "Info": "Choose a file in the S3 location. The files you choose must be in the dataset format that the model needs for training. You can check the data format for your specified model for any potential errors using simple python script. You can also use Sagemaker Ground Truth to create and label training datasets. Learn more". Playground shows the first two sentences. Fields "S3 location" and, with a model, "Validation dataset S3 location (optional)"; placeholder `s3://bucket/path-to-your-data/`.
- **Output data** with "Info": "Choose S3 location to store validation results, metrics, logs, and training data." "S3 location", placeholder `s3://bucket/prefix/object`, constraint "Browse S3 to select the S3 bucket prefix where the output will be stored."
- **VPC settings - optional**, closed at first: "Choose a VPC configuration to access Amazon S3 data source located in your virtual private cloud (VPC). You can create and manage VPC, subnets and security groups in Amazon VPC". "VPC", "Choose the VPC that defines the virtual networking environment for this job.", "No VPC", refresh. With a VPC: "Subnets" and "Security groups" (convention, not captured), both needed, up to 16 and 5. The section opens by itself when one of them is missing on submit.
- **Service access** with "Info": "To run batch inference, you must use a service role with permissions to access and write to S3 on your behalf." Playground writes "To run the job" and shows the shared service role field ("Create and use a new service role", suggested name `AmazonBedrockExecutionRoleForCustomization_<suffix>`, or "Use an existing service role").
- An info box "Set up inference for your fine-tuned model" is left out with "Setup inference".
- Footer: "Cancel", "Create job". On success: flash "Fine-tuning job `<name>` created." and the job's page (convention). A new service role is created before the job and deleted again when the job is refused.

Hyperparameters:

| Label                        | Description                                                                                            | Nova Micro (console)                                       |
| ---------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------- |
| "Epochs"                     | "The maximum number of iterations through the entire training dataset."                                | 2, "Enter an integer between 1 and 50."                    |
| "Batch size"                 | "The number of samples processed before updating model parameters."                                    | 1, disabled                                                |
| "Learning rate"              | "Multiplier that influences the learning rate at which model parameters are updated after each batch." | 0.00001, "Enter a float value between 0.000001 and 0.0001" |
| "Learning rate warmup steps" | "Number of iterations over which learning rate is gradually increased to the initial rate specified."  | 10, "Enter an integer between 0 and 20."                   |

Nova Lite and Nova Pro use the same values (convention). The others come from the AWS user guide, with the same labels:

| Model                       | Epochs               | Batch size       | Learning rate            |
| --------------------------- | -------------------- | ---------------- | ------------------------ |
| Titan Multimodal Embeddings | 1 to 100, no default | 256 to 9216, 576 | 0.00000005 to 1, 0.00005 |
| Llama 3.1 8B Instruct       | 1 to 10, 5           | 1, disabled      | 0.000005 to 0.1, 0.0001  |

A model that is in neither table shows "Playground doesn't know the hyperparameters of this model. The job uses the model's defaults."

## Create Distillation job

From saved console pages of 2026-12-24: empty, with Nova Pro and Nova Micro chosen, and with each input source. h1 "Create Distillation job" with "Info", description "Create a smaller, faster and more cost-effective model for your use case. Model distillation uses synthetic data from a large foundation model (teacher) to fine tune a specialized model (student)." Containers in this order; what is not described is as on the fine-tuning form.

- **Job configuration:** "Job name", "Enter a name to identify the training job necessary to distill and create a new model.", filled in with `distillation-job-<8 hex digits>`.
- **Distilled model details:** "Distilled model name", "Enter a name to identify the newly created distilled model.", filled in with `distilled-model-<8 hex digits>`; "KMS key selection".
- **Teacher model - Student model details** with "Info": "Select a teacher model, then choose a compatible student model from the available options."
  - "Teacher model", "Select a teacher model for generating synthetic data to fine tune a student model." Button "Select Teacher Model" opens the "Select model" dialog, with "3. Inference". It offers only Nova Pro.
  - "Student model", "Select a student model that will be fine tuned by your teacher model." Before a teacher is chosen, an info box "No teacher model selected" / "First choose a teacher model above, then you can select the student model from the same family as the teacher." Then "Select a student model" ("Select an option"): Nova Lite, Nova Micro.
- **Synthetic data generation:** "Model Distillation allows you to generate synthetic responses from a large foundation model (teacher) and use that data to fine-tune a smaller model (student) for your specific use-case."
  - "Max response length" with "Info", "Set inference parameters to influence the response generated by the teacher model." A slider and a number field, 4096, both disabled without a teacher. The console shows no limits; the slider's position at 4096 gives 5120 as the end, and Playground takes 1 to 5120.
  - "Distillation input dataset" with "Info": "Choose a file in the S3 location that either contains prompts or prompt-response pairs or invocation logs to generate synthetic data for student model training. You can check the data format for any potential errors using simple python script." Playground shows the first sentence. Two tiles: "Directly upload dataset in JSONL to S3 location" ("Provide S3 location for prompts or prompt-response pairs to generate synthetic data for student model.") and "Provide access to invocation logs" ("Provide permissions to access logs. Allow access to read prompts or prompt/reponses from invocation logs.", with "responses" spelled right in Playground).
  - Dataset: "S3 location", placeholder `s3://bucket/path-to-your-data/`, constraint "Browse S3 to select the S3 bucket prefix where prompts or prompts-pairs file exist."
  - Invocation logs: "S3 location to access logs" with the same constraint; "Request Metadata Filters - optional", "Apply filters to request metadata attributes in your invocation log.", with rows of "Key" ("Enter key", "Example: Department"), "Condition" ("Equals To", "Not Equals To"), "Value" ("Enter value", "Example: Human Resources") and "Remove", and the button "Add filters for request metadata" (up to 16, Bedrock's limit); then "Read prompts" ("Allow access to read prompts from invocation logs.") or "Read prompt-response pairs" ("Allow access to read prompt-response pairs from invocation logs. Retrieves responses only if there is an exact match between the specified teacher model and the model in the invocation log.").
- **Distillation output metrics** with "Info": "Choose S3 location path to store the training output metrics, input data report, and sample training dataset."
- **VPC settings - optional**, **Service access**, "Cancel" and "Create job". On success: flash "Distillation job `<name>` created." and the job's page (convention).

A single filter is sent on its own, several as `andAll`: all of them have to match.

## Custom model details

Built without a capture. h1 the model name; actions "Copy" (for an "Active" model) and "Delete". Containers (convention):

- **Model details:** "Model name", "Model ARN" (copy), "Status", "Base model" (catalog name; a distilled model shows "Teacher model", "Student model" and "Max response length"), "Customization type", "Creation time", "KMS key" ("AWS owned key" without one), "Job" (link to the job). A copy shows "Copied from" (link to the source model) in the place of "Job", and neither of the next two containers: Bedrock returns no data and no hyperparameters for it.
- **Data:** "Training data", "Validation data", "Output data" (S3 URIs with copy). A model distilled from invocation logs shows "Invocation logs", "Data read from the logs" ("Prompts" or "Prompt-response pairs") and "Request metadata filters" in the place of "Training data".
- **Hyperparameters:** one value per hyperparameter, known ones first ("Epochs", "Batch size", "Learning rate", "Learning rate warmup steps", ...), other keys by name; "No hyperparameters." when there are none. Left out for a distilled model, which takes none.
- There is no "Open in playground": Converse refuses custom models (404).
- **Delete:** a typed confirmation, title "Delete custom model?", text "Deleting `<name>` permanently removes the custom model. Its customization job stays listed. You can't undo this action.", field 'To confirm deletion, type "delete" in the field.', button "Delete". On success: flash "Custom model `<name>` deleted." and the list.

## Customization job details

Built without a capture. h1 the job name; action "Stop job" while the job is "In progress" (a plain confirmation "Stop job `<name>`?" / "The job stops training. You can't restart a stopped job." / "Stop job"; flash "Stopping customization job `<name>`."). The page refreshes by itself while the job runs. A failed job shows its failure message in a red alert "The job failed". Containers (convention):

- **Job details:** "Job name", "Job ARN" (copy), "Status", "Job type", "Source model" (as "Base model" on the model page), "Custom model name" (link once completed), "Service role", "KMS key" ("AWS owned key" without one), "Creation time", "Last modified time", "End time".
- **Data** and **Hyperparameters:** as on the model page.
- **VPC settings** (only with a VPC): "Subnets", "Security groups".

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
- "Save settings" saves (PutModelInvocationLoggingConfiguration) and flashes "Model invocation logging settings saved."; with the toggle turned off it deletes the configuration and flashes "Model invocation logging turned off.". The form then shows the saved state. An audio flag set outside Playground is kept as it is. A new role is created before the save (the emulator checks that it exists) and deleted again when the save is refused. Only what the user changed is saved: the S3 location, the CloudWatch Logs destination and each data type are applied to the current configuration on their own. When logging was turned on or off elsewhere meanwhile, the S3 location or the CloudWatch Logs destination was changed on both sides, or no destination would be left, the save is refused and an alert names what is stored now; saving again replaces it. Any other failure shows above the button.

### Data retention

From the Settings page of the console's newer look (a saved console page, 2026-12-24); the legacy page does not have it. Playground shows it below the logging settings.

- Container header "Data retention" with the external link "Learn more" and the button "Save" (disabled until another mode is chosen). Description "Controls whether Amazon Bedrock retains data from inference requests for this account." The console adds "This setting can be changed at the project-level."; Playground has no projects, so the sentence is left out.
- Select "Account data retention mode":

| Option              | Description                                                                                                                                                                                                                                  | Mode                  |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| Inherit             | Uses the policy configured for this account. If none is configured, the model's default applies.                                                                                                                                             | `inherit`             |
| Default             | Retains data according to each model's default policy.                                                                                                                                                                                       | `default`             |
| Share with provider | Shares retained inputs and outputs with the model provider for abuse detection and potential human review.                                                                                                                                   | `provider_data_share` |
| AWS review          | Allows inputs and outputs to be retained for human review by AWS. This is required by model providers for access to some models. If the model does not require retention or human review, AWS will not retain nor review inputs and outputs. | `aws_review`          |
| No data retention   | No data is retained from inference requests.                                                                                                                                                                                                 | `none`                |

- Below the select, by Playground: "The emulator only stores this setting: a request gets the same answer in every mode."
- "Save" sends the mode and flashes "Data retention settings saved." (by convention). It is a single value, so the user's choice wins over a change made elsewhere. A refused save shows its error below the container and keeps the choice.

## Built without a capture

The list with models, the fields of a chosen VPC, both detail pages, the copy, delete and stop dialogs, the Settings fields behind the logging toggle, and the refresh buttons.

## Left out

| Console item                                                                  | Why                                                                                                                                                                                                                       |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Setup inference" (Provisioned Throughput, custom model deployment)           | The emulator refuses Provisioned Throughput for a custom model (404); `UpdateCustomModelDeployment` and `DeleteCustomModelDeployment` are stubs, so a deployment could never be removed (`bedrock.md` "Scope").           |
| Reinforcement fine-tuning                                                     | The emulator refuses it for every model.                                                                                                                                                                                  |
| Continued pre-training jobs                                                   | The console's own banner retires them; the emulator refuses `CONTINUED_PRE_TRAINING` on Nova.                                                                                                                             |
| Import a model (`CreateModelImportJob`, `CreateCustomModel`), Imported models | An import job completes, but `ListModelImportJobs`, `ListImportedModels` and `DeleteImportedModel` are stubs, and Converse answers 404 for an imported model. `CreateCustomModel` from S3 answers "S3 URI not supported". |
| Tags on custom models and jobs                                                | `jobTags` and `customModelTags` are accepted, but `ListTagsForResource` and `TagResource` answer 404 for custom models and customization jobs, so tags could never be shown.                                              |
| Training and validation metrics                                               | The emulator returns none.                                                                                                                                                                                                |
| "Learn more" on the continued pre-training banner                             | Its target is not in the capture.                                                                                                                                                                                         |
| Where retained data is stored (`PutAccountDataRetentionStorage`)              | A stub, like the calls for the organization and for projects.                                                                                                                                                             |
| "Share" for a custom model                                                    | The emulator has one account.                                                                                                                                                                                             |
| "Open in playground" for a custom model                                       | Converse refuses custom model ARNs (404).                                                                                                                                                                                 |

## Emulator behaviour

From the write probe (`bedrock.md` "Write probe") and while building:

- Fine-tuning works on the base models whose catalog entry lists `FINE_TUNING` (Nova Micro, Lite and Pro, Titan Multimodal Embeddings). Others answer 400 "The provided model identifier is invalid".
- A job is "InProgress" for about half a second, then "Completed", and its custom model appears "Active". `GetModelCustomizationJob` already returns `outputModelArn` while the job runs, before the model exists; Playground links to the model only once the job has completed.
- The training data object is not read or checked; hyperparameters are not validated (any key and value is accepted). The KMS key and the VPC are kept: the job answers both, the model its key.
- A distillation job completes with any teacher, also one that does not exist or is the student itself. The logs and the dataset are not read. Teacher, response length, log source and filters are kept, on the job and on the model.
- Stopping a job that has finished answers 400 `ValidationException` "model customization job `<job arn>` is Completed and is no longer active".
- Get and Delete take the ARN or the name; deleting a custom model leaves its job listed, still pointing at the deleted model.
- A copy job takes about three seconds. It names its target model from the start, but the model is listed, and Get finds it, only once the job has completed. A name in use answers 400 "targetModelName `<name>` is already used by a custom model in this account".
- A copied model has the type `IMPORTED`, the source model's ARN as `baseModelArn` and the copy job's ARN as `jobArn`, without `jobName`. It stays when its source is deleted. Copy jobs stay listed like customization jobs.
- `ListCustomModels` answers `baseModelName` with the model id (`amazon.nova-micro-v1:0`).
- `CreateModelImportJob` takes any S3 URI, also of a bucket that does not exist, and the job is "Completed" in less than three seconds. `GetModelImportJob` and `GetImportedModel` answer, and `ListTagsForResource` returns the tags of the job and of the model.
- Jobs cannot be deleted (no API), so test jobs stay listed until the emulator restarts.
- Invocation logging with CloudWatch Logs needs a log group and a role that both exist: a missing log group or an unknown role answers 400 "Failed to validate permissions for log group: `<name>`, with role: `<role arn>`". The S3 bucket is not checked (not even its name). `roleArn` is required with a CloudWatch destination, and `bucketName` with an S3 one.
- Get answers `{}` when logging is off, and lists only the data type flags that are on.
- `GetAccountDataRetention` and `PutAccountDataRetention` work for all five modes; the mode is `default` at first. Converse answers the same in every mode. The `...DataRetentionStorage` calls for the account, the organization and projects are stubs.
