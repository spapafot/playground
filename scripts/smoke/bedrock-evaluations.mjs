// Browser smoke test for the Bedrock evaluations: create a programmatic job with a new service role
// and watch it complete, create a job with an evaluator model and a RAG job, compare two jobs, stop a job and delete
// them all. Needs the API, the web dev server and the emulator running. Everything it creates is deleted at
// the end (names start with lc-br-eval).
// Usage: node scripts/smoke/bedrock-evaluations.mjs [screenshot directory]
import { api, runSmoke, uniqueSuffix } from './lib/smoke-run.mjs';

const API_URL = process.env.PLAYGROUND_API_URL ?? 'http://127.0.0.1:8787/api';
const JOB_TIMEOUT_MS = 60_000;
const POLL_INTERVAL_MS = 1000;
const JOBS_PATH = '/bedrock/evaluation-jobs';
const JOB_PAGE = /\/bedrock\/evaluations\/arn[^/]+$/;
const FINISHED_STATUSES = new Set(['Completed', 'Failed', 'Stopped']);
const NOVA_PRO_ID = 'amazon.nova-pro-v1:0';
const DATASET_KEY = 'in/prompts.jsonl';
const RECORDS = ['What is a queue?', 'What is a topic?']
  .map((prompt) => JSON.stringify({ prompt, referenceResponse: 'A messaging resource.' }))
  .join('\n');

const suffix = uniqueSuffix();
const prefix = `lc-br-eval-${suffix}`;
const programmaticName = `${prefix}-program`;
const judgeName = `${prefix}-judge`;
const ragName = `${prefix}-rag`;
const stopName = `${prefix}-stop`;
const roleName = `${prefix}-role`;
const outputUri = `s3://${prefix}/results/`;

async function getJob(arn) {
  const response = await api('GET', `${JOBS_PATH}/${encodeURIComponent(arn)}`);
  return (await response.json()).evaluationJob;
}

async function waitUntilFinished(arn) {
  const deadline = Date.now() + JOB_TIMEOUT_MS;
  for (;;) {
    const job = await getJob(arn);
    if (FINISHED_STATUSES.has(job.status)) return job;
    if (Date.now() > deadline) throw new Error(`${job.name} is still ${job.status}`);
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

async function prepareBucket() {
  await api('POST', '/s3/buckets', { name: prefix });
  const upload = await fetch(
    `${API_URL}/s3/buckets/${prefix}/object?key=${encodeURIComponent(DATASET_KEY)}`,
    { method: 'PUT', headers: { 'Content-Type': 'application/jsonl' }, body: RECORDS },
  );
  if (!upload.ok) throw new Error(`Upload answered ${upload.status}`);
}

async function selectNovaPro(page, buttonName) {
  await page.getByRole('button', { name: buttonName, exact: true }).click();
  const modal = page.getByRole('dialog', { name: 'Select model' });
  await modal.getByRole('option', { name: 'Amazon', exact: true }).click();
  await modal
    .getByRole('listbox', { name: '2. Models' })
    .getByRole('option', { name: 'Nova Pro', exact: true })
    .click();
  await modal.getByRole('button', { name: 'Apply' }).click();
}

/** Submits the form and returns the job whose page opens. */
async function createAndOpen({ page, expectText }, jobName) {
  await page.getByRole('button', { name: 'Create', exact: true }).click();
  await page.waitForURL((url) => JOB_PAGE.test(url.pathname));
  await expectText(`Evaluation job ${jobName} created.`);
  await page.getByRole('heading', { level: 1, name: jobName }).waitFor();
  await page.getByText('Completed', { exact: true }).waitFor({ timeout: JOB_TIMEOUT_MS });
  return getJob(decodeURIComponent(new URL(page.url()).pathname.split('/').pop()));
}

function expectJob(job, expected) {
  for (const [name, value] of Object.entries(expected)) {
    if (JSON.stringify(job[name]) !== JSON.stringify(value)) {
      throw new Error(`Unexpected ${name}: ${JSON.stringify(job[name])}`);
    }
  }
}

async function createProgrammatic(tools) {
  const { page, log, openPage, screenshot } = tools;
  log('Create a programmatic evaluation with a new service role');
  await openPage('/bedrock/evaluations');
  await page.getByRole('heading', { name: /Model evaluations/ }).waitFor();
  await screenshot('evaluations');
  await page.getByRole('button', { name: 'Create', exact: true }).last().click();
  await page.getByRole('menuitem', { name: 'Automatic: Programmatic' }).click();
  await page.getByRole('textbox', { name: 'Evaluation name' }).fill(programmaticName);
  await selectNovaPro(page, 'Select model');
  await page.getByRole('radio', { name: 'Question and answer' }).check();
  // Accuracy of BoolQ only: every other metric and dataset makes the job longer
  await page.getByRole('button', { name: 'Remove Toxicity' }).click();
  await page.getByRole('button', { name: 'Remove Robustness' }).click();
  await page.getByRole('checkbox', { name: 'Natural Questions' }).uncheck();
  await page.getByRole('checkbox', { name: 'Trivia QA' }).uncheck();
  await page.getByRole('textbox', { name: 'Specify the S3 location S3 URI' }).fill(outputUri);
  await page.getByRole('textbox', { name: 'Service role name' }).fill(roleName);
  await screenshot('create-programmatic');
  const job = await createAndOpen(tools, programmaticName);
  expectJob(job, {
    models: [{ modelIdentifier: NOVA_PRO_ID, inferenceParams: null }],
    outputS3Uri: outputUri,
  });
  const accuracy = page.getByRole('table', { name: 'Builtin.Accuracy' });
  await accuracy.getByRole('row', { name: /^BoolQ [0-9.]+ \d+ \d+/ }).waitFor();
  await page.getByRole('table', { name: 'Prompts of Builtin.BoolQ' }).waitFor();
  await screenshot('programmatic-details');
  return job;
}

async function chooseRole(page, roleArn) {
  await page.getByRole('radio', { name: 'Use an existing service role' }).check();
  await page.getByRole('button', { name: /^Service role/ }).click();
  await page.getByRole('option', { name: roleArn.split('/').pop() }).click();
}

async function createJudge(tools, roleArn) {
  const { page, log, openPage, screenshot } = tools;
  log('Create an evaluation with an evaluator model and a custom metric');
  await openPage('/bedrock/evaluations');
  await page.getByRole('button', { name: 'Create', exact: true }).last().click();
  await page.getByRole('menuitem', { name: 'Automatic: LLM as a judge' }).click();
  await page.getByRole('textbox', { name: 'Evaluation name' }).fill(judgeName);
  await selectNovaPro(page, 'Select model: Evaluator model');
  await selectNovaPro(page, 'Select model: Model to evaluate');
  await page.getByRole('checkbox', { name: 'Correctness' }).check();
  await selectNovaPro(page, 'Select model: Evaluator model for custom metrics');
  await page.getByRole('button', { name: 'Add custom metrics' }).click();
  await page.getByRole('textbox', { name: 'Metric name' }).fill('Politeness');
  await page
    .getByRole('textbox', { name: 'Instructions' })
    .fill('Rate how polite the response is.\n\nResponse: {{prediction}}');
  await page.getByRole('textbox', { name: 'Value 1' }).fill('0');
  await page.getByRole('textbox', { name: 'Description 1' }).fill('Rude');
  await page.getByRole('textbox', { name: 'Value 2' }).fill('1');
  await page.getByRole('textbox', { name: 'Description 2' }).fill('Polite');
  await page
    .getByRole('textbox', { name: 'Choose a prompt dataset S3 URI' })
    .fill(`s3://${prefix}/${DATASET_KEY}`);
  await page.getByRole('textbox', { name: 'Evaluation results S3 URI' }).fill(outputUri);
  await chooseRole(page, roleArn);
  await screenshot('create-judge');
  const job = await createAndOpen(tools, judgeName);
  expectJob(job, {
    evaluatorModelIdentifiers: [NOVA_PRO_ID],
    customMetricsEvaluatorModelIdentifier: NOVA_PRO_ID,
  });
  await page.getByText('Not scored').first().waitFor();
  await screenshot('judge-details');
}

async function confirmDelete(page) {
  const dialog = page.getByRole('dialog', { name: 'Delete evaluations' });
  await dialog.getByRole('button', { name: 'Delete evaluations' }).click();
}

/** Uses responses of its own: a knowledge base would have to be created and synced first. */
async function createRag(tools, roleArn) {
  const { page, log, openPage, screenshot, expectText } = tools;
  log('Create a RAG evaluation from the RAG tab and delete it');
  await openPage('/bedrock/evaluations');
  await page.getByRole('tab', { name: 'RAG' }).click();
  await expectText('No RAG evaluations to display');
  await screenshot('rag-tab');
  await page.getByRole('button', { name: 'Create', exact: true }).last().click();
  await page.getByRole('textbox', { name: 'Evaluation name' }).fill(ragName);
  await selectNovaPro(page, 'Select model: Evaluator model');
  await selectNovaPro(page, 'Select model: Response generator model');
  await page.getByRole('button', { name: 'configurations' }).click();
  const dialog = page.getByRole('dialog', { name: 'Configurations' });
  await dialog.getByRole('spinbutton').fill('7');
  await dialog.getByRole('textbox', { name: 'Key' }).fill('year');
  await screenshot('rag-configurations');
  await dialog.getByRole('button', { name: 'Close', exact: true }).click();
  await screenshot('create-rag');
  await page.getByRole('radio', { name: 'Bring your own inference responses' }).check();
  await page.getByRole('textbox', { name: 'Source name' }).fill('my-rag');
  await page
    .getByRole('textbox', { name: 'Dataset for evaluation S3 URI' })
    .fill(`s3://${prefix}/${DATASET_KEY}`);
  await page.getByRole('textbox', { name: 'Results for evaluation S3 URI' }).fill(outputUri);
  await chooseRole(page, roleArn);
  const job = await createAndOpen(tools, ragName);
  expectJob(job, { applicationType: 'RagEvaluation', ownResponsesName: 'my-rag' });
  await expectText('The job wrote no results to its S3 location');
  await screenshot('rag-details');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await confirmDelete(page);
  await expectText(`Evaluation job ${ragName} deleted.`);
  await page.getByRole('tab', { name: 'RAG', selected: true }).waitFor();
}

async function compareJobs({ page, log, openPage, screenshot }) {
  log('Compare the two completed jobs');
  await openPage('/bedrock/evaluations');
  await page.getByRole('checkbox', { name: `Select ${programmaticName}` }).check();
  await page.getByRole('checkbox', { name: `Select ${judgeName}` }).check();
  await page.getByRole('button', { name: 'Compare', exact: true }).click();
  const metrics = page.getByRole('table', { name: 'Metrics comparison' });
  await metrics.getByRole('row', { name: /^Accuracy Question and answer BoolQ/ }).waitFor();
  await metrics.getByRole('row', { name: /^Politeness .* Not scored/ }).waitFor();
  await screenshot('compare');
}

async function stopAndDelete({ page, log, openPage, screenshot, expectText }, roleArn) {
  log('Stop a running job from the list');
  const response = await api('POST', JOBS_PATH, {
    jobName: stopName,
    source: { type: 'model', modelIdentifier: NOVA_PRO_ID },
    datasets: [
      { taskType: 'Summarization', name: 'Builtin.Gigaword', metricNames: ['Builtin.Accuracy'] },
    ],
    outputS3Uri: outputUri,
    roleArn,
  });
  const { evaluationJob } = await response.json();
  await openPage('/bedrock/evaluations');
  await page.getByRole('checkbox', { name: `Select ${stopName}` }).check();
  await page.getByRole('button', { name: 'Stop', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: `Stop evaluation job ${stopName}?` });
  await dialog.getByRole('button', { name: 'Stop', exact: true }).click();
  await expectText(`Stopping evaluation job ${stopName}.`);
  const stopped = await waitUntilFinished(evaluationJob.arn);
  if (stopped.status !== 'Stopped') throw new Error(`The job did not stop: ${stopped.status}`);

  log('Delete the jobs from the list');
  await openPage('/bedrock/evaluations');
  for (const name of [programmaticName, judgeName, stopName]) {
    await page.getByRole('checkbox', { name: `Select ${name}` }).check();
  }
  await screenshot('evaluations-selected');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await screenshot('delete-evaluations');
  await confirmDelete(page);
  await expectText('3 evaluation jobs deleted.');
}

async function listJobs(applicationType) {
  const response = await api('GET', `${JOBS_PATH}?applicationType=${applicationType}`);
  return (await response.json()).evaluationJobs;
}

async function deleteLeftJobs() {
  const evaluationJobs = [
    ...(await listJobs('ModelEvaluation')),
    ...(await listJobs('RagEvaluation')),
  ];
  // A job that is being deleted can be gone before the next call
  const left = evaluationJobs.filter(
    ({ name, status }) => name.startsWith(prefix) && status !== 'Deleting',
  );
  if (left.length === 0) return;
  for (const { arn } of left) await waitUntilFinished(arn);
  await api('POST', `${JOBS_PATH}/batch-delete`, { jobArns: left.map(({ arn }) => arn) });
}

await runSmoke({
  name: 'bedrock-evaluations',
  warmUpPaths: [
    '/bedrock/evaluations',
    '/bedrock/evaluations/create',
    '/bedrock/evaluations/create-judge',
    '/bedrock/evaluations/create-rag',
  ],
  walk: async (tools) => {
    await prepareBucket();
    const { roleArn } = await createProgrammatic(tools);
    await createJudge(tools, roleArn);
    await compareJobs(tools);
    await createRag(tools, roleArn);
    await stopAndDelete(tools, roleArn);
  },
  cleanUp: async () => {
    await deleteLeftJobs();
    await api('POST', `/s3/buckets/${prefix}/empty`);
    await api('DELETE', `/s3/buckets/${prefix}`);
    await api('DELETE', `/iam/roles/${roleName}`);
  },
});
