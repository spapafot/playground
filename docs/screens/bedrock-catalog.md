# Amazon Bedrock catalog screens

The catalog area of Amazon Bedrock (Wave 4): Overview, Model catalog and model details, the Playground and the Tokenizer. Labels are verbatim from the real console unless marked "(convention)". The shared chrome, side navigation, scope and emulator behaviour are in `bedrock.md`; `docs/service-coverage/bedrock.md` records what is built.

## Captures

Saved console pages of 2026-11-20:

| File                               | Screen                                                                  |
| ---------------------------------- | ----------------------------------------------------------------------- |
| `01-overview.html`                 | Overview (`#/`)                                                         |
| `03-model-catalog-serverless.html` | Model catalog, Serverless tab, grid view (`#/model-catalog`)            |
| `09-playground.html`               | Playground before a model is chosen (`#/playground`)                    |
| `10-playground-select-model.html`  | The "Select model" modal over the playground (shared, see `bedrock.md`) |
| `11-tokenizer.html`                | Tokenizer before a model is chosen (`#/tokenizer`)                      |

`04-model-catalog-marketplace.html` is the Bedrock Marketplace tab, which is left out.

Saved console pages of 2026-11-21, taken because the playground with a model chosen had been built without a capture and drifted from the console:

| File                               | Screen                                                                      |
| ---------------------------------- | --------------------------------------------------------------------------- |
| `01-playground-empty.html`         | Playground before a model is chosen (same as `09` above)                    |
| `02-playground-select-model.html`  | The "Select model" modal, Amazon selected, no model chosen                  |
| `03-playground-chat.html`          | Playground in Chat mode with Nova 2 Lite (a global profile), chat empty     |
| `04-model-catalog-serverless.html` | Model catalog, Serverless tab, grid view: the same layout as the 2026-11-20 |

Extraction tip: the Bedrock playground pages carry `data-testid` attributes (`chat-playground`, `LigerPlayground-main-grid`, `commonModelSelectorWithOptions`), and a DOM outline (tag, role, aria label, placeholder, own text) shows far more than the text alone: the modal's search field and the Bedrock playground's icon buttons exist only as attributes. Render each capture to a PNG (Edge, JavaScript off) to compare it with Playground. Bedrock still uses the older Cloudscape theme (`<body class="awsui-visual-refresh">`: orange pill buttons); Playground keeps its own theme.

## Playground routes and API

| Route                             | Page                                                                             |
| --------------------------------- | -------------------------------------------------------------------------------- |
| `/bedrock/overview`               | Overview (the service home)                                                      |
| `/bedrock/model-catalog`          | Model catalog                                                                    |
| `/bedrock/model-catalog/:modelId` | Model details (built without a capture); the model id is one URL-encoded segment |
| `/bedrock/playground`             | Playground; `?modelId=<model or system profile id or ARN>` preselects the model  |
| `/bedrock/tokenizer`              | Tokenizer                                                                        |

Document titles: "Overview", "Model Catalog" (the console's capital C), `<model id> | Model Catalog`, "Playground" and "Tokenizer", each followed by `| Amazon Bedrock | us-east-1`. The console titles the playground and the tokenizer only "Amazon Bedrock | <region>".

API (`/api/bedrock`):

| Method and path                   | Operation                        | Answer                                                                               |
| --------------------------------- | -------------------------------- | ------------------------------------------------------------------------------------ |
| `GET /foundation-models`          | ListFoundationModels             | `{ models }`                                                                         |
| `GET /foundation-models/:modelId` | GetFoundationModel               | `{ model }`                                                                          |
| `POST /runtime/converse`          | Converse                         | `{ reply: { text, stopReason, inputTokens, outputTokens, totalTokens, latencyMs } }` |
| `POST /runtime/count-tokens`      | CountTokens with a Converse body | `{ inputTokens }`                                                                    |

Converse takes `{ modelId, system?, messages: [{ role, text }], inferenceConfig?: { temperature, topP, maxTokens, stopSequences } }`; CountTokens takes `{ modelId, system?, messages }`. The API refuses a temperature or top P outside 0 to 1, a maximum length that is not a whole number of at least 1, an empty stop sequence and an empty message (400 `VALIDATION_ERROR`).

## Overview

- **Header:** "Overview" with "Info".
- **Console layout** (top to bottom): a "Quickstart" card ("Get started with Amazon Bedrock and make your first API call in under 5 minutes. Learn how to generate text, stream responses, or analyze media.", "View Quickstart"); "Model catalog" ("Amazon Bedrock supports over 100 foundation models from industry-leading providers and emerging leaders. Select a serverless model or Bedrock Marketplace model that is best suited for achieving your unique goals.", "View Model catalog"); a "Model spotlight" carousel with "Open in playground" ("Previous slide", "Next slide", "Slide 1", "Slide 2"); "Get started by using API Keys" ("View API keys"); "Labs" (Quotas, Compare models); then the sections below. Each section is a heading and a grid of features: a bold title, a description and a link.
- **Test:** "Playground" (New) "Experiment with multiple AI models in one place. Fine-tune parameters, compare performance, and find the perfect model for your use case. Test different configurations side-by-side to optimize results before deployment." "Open playground"; "Tokenizer" (New) "When you run inference with a foundation model, you’re charged for the number of tokens in your input and output. With the tokenizer, you can estimate the number of tokens in your input and refine it as necessary to account for cost, as well as token quotas." "View Tokenizer".
- **Infer:** "Cross-region inference" "Cross-region inference enables you to seamlessly manage unplanned traffic bursts by utilizing compute across different AWS Regions. With cross-region inference, you can distribute traffic across multiple AWS Regions, enabling higher throughput and enhanced resilience during periods of peak demands." "View cross-region inference"; "Batch inference" "Run model inference on multiple prompts asynchronously to accelerate the processing of large datasets." "View batch inference"; "Provisioned Throughput" "Use Provisioned Throughput to manage RPM, tokens, and other deployment-based requirements by maintaining predictable performance and a stable environment. By default, you pay as you go for model usage." "View Provisioned Throughput".
- **Tune:** "Custom models" "Customize a model with Distillation or Supervised fine-tuning." (its row of features was empty in the capture); "Other capabilities": "Prompt router models" "Enables you to use a combination of foundation models for your generative AI applications to achieve better performance at lower cost and latency than any single model." "View Prompt routers models"; "Imported models"; "Marketplace model deployments".
- **Build:** "AgentCore" ("Go to AgentCore"); "Knowledge Bases (KB)" "KBs let you connect your enterprise data to foundation models for retrieval-augmented generation (RAG), with built-in connectors, fully managed ingestion, and agentic retrieval, all without any infrastructure to manage." "View Knowledge Bases"; "Flows"; "Automated Reasoning" "Create and manage policies that encapsulate the rules of a knowledge domain into a structured format. These policies can be used with Automated Reasoning checks in Amazon Bedrock Guardrails to ensure foundational models content is factually accurate." "View Automated Reasoning"; "Guardrails" "To prevent inappropriate, offensive, or harmful content, apply filters to ensure that the generated content adheres to the standards or guidelines that you have established." "View Guardrails"; "Prompt Management"; "Data automation" "Bedrock Data automation is a new Generative AI (GenAI)-powered multi-modal service that enables developers to transform unstructured content from their enterprise documents, images, video, and audio into structured data needed to power their GenAI and ETL (Extract, Transform, Load) applications." "View Data automation".
- **Assess:** "Evaluations" "Evaluate the performance or effectiveness of your models and Knowledge Bases."; "Model Evaluation" "Model evaluations jobs allow you to evaluate and compare a model's outputs using either automated metrics to human to evaluate the model's output." "View model evaluations"; "Knowledge Base evaluations" "Evaluate the performance or effectiveness of your knowledge bases. Choose to create an evaluation job that uses Large Language Models (LLMs) to compute metrics (automated) to help you assess performance." "View Knowledge Base evaluations".
- **Playground:** one container per section, with only the features Playground builds, each link going to its Playground page: Model catalog (its text without "or Bedrock Marketplace model"); Test (the Bedrock playground, Tokenizer); Infer (Cross-region inference to Inference profiles, Batch inference); Tune (Custom models with a "View Custom models" link (convention), Prompt router models); Build (Knowledge Bases (KB), Automated Reasoning, Guardrails, Data automation); Assess (Model Evaluation and Knowledge Base evaluations, both to Evaluations). The "New" badges are left out.

## Model catalog

- **Header:** "Model catalog" with the counter "(206)" (all models; Playground counts the emulator's serverless catalog), the view toggle with icon buttons "grid view" and "table view", and the description "Discover Bedrock serverless or Marketplace models that best fit your use case. To get started using a serverless model, select it from the model catalog and open it in the playground. For Marketplace models, subscribe and deploy." Playground drops the Marketplace parts: "Discover Bedrock serverless models that best fit your use case. To get started using a serverless model, select it from the model catalog and open it in the playground."
- **Banner (left out):** warning "Anthropic requires first-time customers to submit use case details before invoking a model, once per account or once at the organization's management account. The information you submit will be shared with Anthropic." with "Submit use case details".
- **Tabs (left out):** "Serverless (57)" and "Bedrock Marketplace (149)". Playground shows the serverless catalog without a tab bar.
- **Filters panel** (left of the cards): heading "Filters", then expandable sections with checkboxes and counts: "Providers" (`<provider> (<count>)`, ten listed, then "Show 10 more"), "Input modalities" ("Text (57)", "Image (37)", "Video (5)"), "Output modalities" ("Text (51)", "Embedding (6)"), and "Spotlight" (collapsed). Playground keeps Providers, Input modalities and Output modalities, counted over the emulator's catalog; "Show <n> more" turns into "Show fewer" (convention). A model must match one checked option in every group that has one.
- **Toolbar:** a property filter with the placeholder "Find models" (Playground: a text filter that matches the name, id or provider), a sort select ("Sort by" icon, "Recently released"; left out: the emulator has no release dates), and pagination on the right. 30 models per page.
- **Card:** provider logo, the model name as a link to the model page (`#/model-catalog/serverless/<model id>`), "By <provider>", a "New" badge, a description, "Serverless" with an icon, a "Cross-region inference" popover trigger on models that have system inference profiles, and an icon-only actions menu. Playground shows the name link, "By <provider>", the model id and "Input: <modalities> | Output: <modalities>" in place of the description (convention: the emulator returns no description, version or badge), "Serverless" and, for models with system profiles, the "Cross-region inference" popover listing each profile's name and id (convention). Logos and the actions menu are left out.
- **Table view** (built without a capture): columns "Model name" (link), "Provider", "Model ID", "Input modalities", "Output modalities", "Lifecycle status".
- **Empty states (convention):** "No models" / "The emulator's model catalog is empty."; "No matches" / "No models match the filters." with "Clear filters", which clears the checkboxes and the text.

## Model details (built without a capture)

- **Header:** the model name, "By <provider>" as its description, and "Open in playground" (primary) for models with text output; it opens `/bedrock/playground?modelId=<model id>`.
- **Model details:** "Model ID" and "Model ARN" (copy buttons), "Provider", "Input modalities", "Output modalities", "Response streaming" ("Supported" or "Not supported"), "Inference types" ("On-demand", "Provisioned"), "Customizations" ("Fine-tuning", "Continued pre-training", "Distillation"), "Lifecycle status" ("Active", "Legacy").
- **Cross-region inference:** a table of the system inference profiles that route to the model: "Inference profile name", "Inference profile ID", "Destination Regions"; empty state "No inference profiles" / "No system inference profile routes to this model."
- **Breadcrumbs:** "Amazon Bedrock" > "Model catalog" > the model name (the id until it has loaded).
- **Not found:** "Model not found" with the emulator's message and "Go to the model catalog". GetFoundationModel answers 400 `ValidationException` for an unknown id and 404 for a retired model; both show this state.

## Playground

- **Heading:** the console's `<h1>` "Playground" is for screen readers only; the breadcrumb reads "Playground". This console does the same and adds its info alert (convention) above the page: "No model runs in the emulator": "Every reply starts with the fixed text "No language model runs in this emulator." and is cut to the maximum length or at a stop sequence. The emulator estimates the token counts in the same way for every model."
- **No model chosen** (`09`, `01`): one tall container with four tiles (Text, Audio, Image, Video), the heading "Select a model to get started", "You can configure model parameters and generate content with AI." and the primary "Select model", which opens the shared "Select model" modal (`bedrock.md` "Shared form pieces"). Playground offers only models with text output (embedding and image models refuse Converse) and draws its own line icons in the tiles.
- **Chat mode with a model** (`03`), one container top to bottom:
  - **Mode bar**, with a divider under it: "Mode" and a select showing "Chat"; on the right the "Compare mode" toggle, the "More options" menu and "Build". Playground: the select offers only "Chat"; More options and Build are left out.
  - **Control bar:** the "Open configurations" icon button, the model's name as a heading (the model, not the inference profile: the capture used the global profile "GLOBAL Amazon Nova 2 Lite" and the heading reads "Nova 2 Lite"), then on the right "Input", "Output" and "Latency" as popover triggers (dotted underline), each followed by ": ---" until a response, in one grey pill; then a toolbar ("Control bar buttons") with "Clear" (a brush icon) and "Copy playground chat/text", both disabled while the chat is empty.
  - **Chat:** fills the container; while empty it shows "Write a prompt and choose Run to generate a response." in italics with an info icon, just above the prompt.
  - **Prompt:** an editor labelled "Write a prompt. Press Shift + Enter to add a new line. Press Enter to generate a response." with a tool row: "Attach File" (a menu), "Enter text to optimize", a divider, "Expand", and on the right "Run" (primary, play icon). Run is enabled even while the prompt is empty. Playground leaves out Attach File and prompt optimization; Run does nothing on an empty prompt and is disabled while a prompt runs or a setting is invalid; Enter runs.
- **Bedrock playground behaviour in this console:** every Run sends the whole conversation, the system prompt and the settings through ConverseStream, and each piece of the reply shows as soon as it arrives, as plain text. The readings show the last reply's input tokens, output tokens and latency (`<n> ms`). "Clear" empties the chat. "Copy playground chat/text" copies the chat as `User: <prompt>` and `<model name>: <reply>` paragraphs (convention), with "[Stopped]" or "[Failed: <message>]" after a reply that broke off. A prompt that is stopped or fails before any text came stays in the chat, marked "Stopped" or with "Failed to run the prompt" and the emulator's message; an empty input gets it back, to be changed or run again. It is not sent with the next prompt, because Converse takes no turn without a reply. The page is as high as the window: the chat scrolls in its own area and follows the newest text until the user scrolls up, while the prompt field and Run or Stop stay in view.
- **While a reply arrives (built without a capture):** "Stop" takes the place of "Run". It closes the connection, and so does leaving the page; the API then closes the call to the emulator. The text that had arrived stays, marked "Stopped", and is part of the conversation from then on. An error in the middle of a reply shows below the text so far, under "The response broke off".
- **Compare mode (built without a capture; the capture shows only the toggle):** two or three columns side by side, each a control bar, a chat and, above the chat, its own configurations. The first column keeps the chat of the page; a new one asks for a model. "Add model" in the mode bar adds the third column, and the cross in a control bar ("Remove model") takes one away while there are three. One prompt field under the columns sends to every column that has a model, at the same time. A model that fails shows its error in its own column and the others go on; the prompt goes back into an empty input only if no column got any text. The buttons stand next to the name and the readings below them, wrapped to the width of the column; where the columns get too narrow, the models stand below each other and scroll together. "Stop" stops all of them. The toggle and both buttons are disabled while a reply arrives. Turning the mode off shows the first column again, and the others are back when it is turned on.
- **Still built without a capture** (captures requested 2026-11-21):
  - The configurations panel. Playground opens a "Configurations" container right of the chat from "Open configurations": "Model" with the model or `<model> (<profile>)`, the called id and "Change" (convention: the console's control bar has no way to change the model, so Playground puts it here); "System prompts" (textarea, placeholder "Enter a system prompt"); "Randomness and diversity" with "Temperature" and "Top P" (a slider from 0 to 1 and a number field each; "Enter a number from 0 to 1."); "Length" with "Maximum length" ("Enter a whole number of at least 1.") and "Stop sequences" (a field, "Add", and a token per sequence with "Remove <sequence>"). Defaults (convention): temperature 0.7, top P 0.9, maximum length 2048, no stop sequences. Top K is left out: Converse has no field for it.
  - A chat turn: Playground shows each prompt under "User" and each reply under the model name with "Stop reason", "Input tokens", "Output tokens" and "Latency"; "Generating response" while a prompt runs.
  - The popover text of the readings (Playground: "The number of input tokens of the last response.", "The number of tokens the model generated in the last response.", "The time the model took to return the last response.") and the format of their values.
  - "Expand" (Playground: a taller editor, and the button turns into "Collapse"), the Mode options, the More options menu.
- **Left out:** Build, More options, Apply (to a prompt or flow), saving or exporting a chat, attachments and prompt optimization.

## Tokenizer

- **Header:** "Tokenizer" with "Info" and the description "When you run inference with a foundation model, you’re charged for the number of tokens in your input and output. With the tokenizer, you can estimate the number of tokens in your input and refine it as necessary to account for cost, as well as token quotas."
- **Layout:** three containers side by side: Model (narrow), Input (wide), Token result (narrow).
- **Model:** heading "Model", "Select a model to begin generating a token count.", the primary "Select model" (the shared modal). Once a model is chosen Playground shows its name above the button, which reads "Change" (convention). Playground offers only Anthropic models with text output: CountTokens counts tokens for Anthropic models only (see "Emulator behaviour").
- **Input:** heading "Input", "Enter a prompt and choose **Count tokens**.", "Insert sample text" on the right; a prompt editor ("Write a prompt. Press Shift + Enter to add a new line. Press Enter to generate a response.") with the "Clear text" icon at its bottom left and the primary "Count tokens" at its bottom right. The editor and both buttons are disabled until a model is chosen. The console's sample text is not in the capture; Playground inserts its own (convention). Enter in the prompt counts too.
- **Token result:** heading "Token result", "Tokens" and the count as a large value ("--" in the console; "-" in Playground until a count, per the writing rules).
- **Error (convention):** "Failed to count tokens" with the emulator's message.

## Built without a capture

The model details page; the catalog's table view, empty states and cross-region popover content; the playground's configurations panel, chat turn, Stop, Compare mode, reading popovers, Expand and info alert; the "Select model" modal after a model is chosen ("3. Inference"); the tokenizer's sample text and error alert.

## Left out

| Item                                                                                                      | Reason                                                                    |
| --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Overview: Quickstart, Model spotlight, API keys, Labs                                                     | Static or marketing content, or pages excluded in `bedrock.md` "Scope".   |
| Overview: Imported models, Marketplace model deployments                                                  | Their pages are not built (`bedrock.md` "Scope").                         |
| Overview: AgentCore                                                                                       | Playground has no AgentCore console yet.                                  |
| Catalog: Bedrock Marketplace tab, "Submit use case details"                                               | No Marketplace in the emulator; console-only action.                      |
| Catalog: Spotlight filter, "Recently released" sort, "New" badges, descriptions, logos, card actions menu | Console data the emulator's catalog does not return.                      |
| Playground: Build, More options, Apply, saving                                                            | Out of scope for the task; the chat is enough to exercise a model id.     |
| Playground: Attach File, "Enter text to optimize"                                                         | The Playground API sends text only to Converse; OptimizePrompt not built. |
| Playground: Top K                                                                                         | Converse's inferenceConfig has no Top K.                                  |

## Emulator behaviour

Probed against release 1.0.533 on 2026-11-20, beside the shared notes in `bedrock.md`:

- `ListFoundationModels` returns 121 models from 18 providers, all `ON_DEMAND` (24 also `PROVISIONED`; on release 1.0.1341, 11 models list `PROVISIONED` alone); 4 Cohere text models are `LEGACY`. `GetFoundationModel` answers the same fields as the list for every listed model.
- `GetFoundationModel` answers 400 `ValidationException` "The provided model identifier is invalid." for an unknown id, and 404 "This model version has reached the end of its life." for retired models such as Claude 3 Haiku, which the list leaves out. Converse and CountTokens still accept those retired ids, and the system inference profiles (`us.anthropic.claude-3-haiku-...`) still route to them.
- Converse works for 85 of the 90 models with text output. It refuses the 4 legacy Cohere text models ("does not support the Converse API", 400) and `amazon.nova-micro-v1:0` on demand ("Invocation of model ID ... with on-demand throughput isn’t supported", 400; its `us.` system profile works). Embedding, image and video models refuse it too.
- The reply is "No language model runs in this emulator. <model id> generated no text for this request. The request carried <n> message(s) and <n> input token(s)." cut to `maxTokens` (`stopReason` `max_tokens`) or at a stop sequence (`stop_sequence`). The text keeps the stop sequence at its end ("No language model runs in this emulator" for the stop sequence "emulator"), where AWS leaves it out. `metrics.latencyMs` is a few milliseconds.
- ConverseStream (release 1.0.1341) sends the same reply in pieces of a few words, all within a few milliseconds, so "Stop" is hard to reach in time. A short reply comes in one piece. The legacy Cohere text models answer 400 "The model is unsupported for streaming."
- CountTokens counts only for the 15 Anthropic models (and their system profiles); every other model answers 400 "The provided model doesn't support counting tokens." An empty text counts 0 tokens; a system prompt adds to the count.
