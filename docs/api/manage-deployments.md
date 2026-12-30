---
title: Manage Deployments
---

# Manage Deployments

Use the Nosana REST API or TypeScript SDK to list, inspect, stop, and archive deployments.

## Prerequisites

- **API Key**: See the [API key guide](/api/get-api-key).
- **Existing deployments**: Created via the API, SDK, or dashboard.

All examples assume you have your API key set up. For the SDK, initialize the client:

```ts twoslash
declare const process: { env: Record<string, string> };
// ---cut---
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';

const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: {
    apiKey: process.env.NOSANA_API_KEY,
  },
});
```

For the API, set your API key:

```bash
export NOSANA_API_KEY="nos_xxx_your_api_key"
```

## List Deployments

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const { deployments } = await client.api.deployments.list();
```

== HTTP API

```bash
curl -s \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  https://api.nosana.com/deployments | jq .
```

:::

## Get a Deployment

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
```

== HTTP API

```bash
curl -s \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID | jq .
```

:::

## Get a Deployment Job

Fetch a single job belonging to a deployment. The returned job carries the node
job API (`ssh`, `terminal`, `definition`, `logs`, …) attached — authorized by
the deployment manager signing on the deployment's behalf, so it works without a
local wallet. Throws if the job has no assigned node yet.

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
const job = await deployment.getJob('YOUR_JOB_ID');

// Stream the job's task logs (history first, then live). `logs()` returns a
// subscription; call close() when you're done.
const logs = job.logs({
  onData: (log) => console.log(`[${log.opId}]`, log.message),
  onError: (err) => console.error('log stream error:', err),
});
// …later
logs.close();

// Connect over SSH: authorize a public key, then print the ready-to-run command.
await job.ssh.add('ssh-ed25519 AAAA... you@laptop');
const ssh = job.ssh.command({ identityFile: '~/.ssh/id_ed25519' });
console.log(ssh.formattedCommand);
```

== HTTP API

```bash
curl -s \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/jobs/YOUR_JOB_ID | jq .
```

:::

The job carries the same node job API as [`jobs.get`](/api/jobs#manage-an-active-job) — inspect operations, stream stats, restart or stop operations, collect results, and open a terminal, all on the returned object.

## Update Job Definition (Create a Revision)

Create a new revision of the job definition for an existing deployment:

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');

await deployment.createRevision({
  version: '0.1',
  type: 'container',
  meta: { trigger: 'api' },
  ops: [
    {
      type: 'container/run',
      id: 'hello-world',
      args: {
        cmd: 'echo hello world v2',
        image: 'ubuntu',
      },
    },
  ],
});
```

== HTTP API

```bash
curl -s \
  -X POST \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d @job-definition.json \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/create-revision | jq .
```

:::

The body should contain a `job_definition` matching the structure described in the job definition docs.

## Update Replica Count

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
await deployment.updateReplicaCount(3);
```

== HTTP API

```bash
curl -s \
  -X PATCH \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"replicas": 3}' \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/update-replica-count | jq .
```

:::

## Update Schedule (SCHEDULED Strategy Only)

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
await deployment.updateSchedule('0 0 * * *'); // daily at midnight
```

== HTTP API

```bash
curl -s \
  -X PATCH \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"schedule": "0 0 * * *"}' \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/update-schedule | jq .
```

:::

> **Note**: The schedule only applies to deployments using the `SCHEDULED` strategy.  
> For cron syntax examples, see **[Deployment Strategies](/deployments/strategies)**.

## Update Timeout

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
await deployment.updateTimeout(120); // minutes
```

== HTTP API

```bash
curl -s \
  -X PATCH \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"timeout": 120}' \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/update-timeout | jq .
```

:::

## Update Market

Move a deployment to a different market. If the deployment is `RUNNING`, its current jobs are stopped and relisted on the new market: `SIMPLE` and `SIMPLE-EXTEND` relist the stopped count immediately, `INFINITE` refills each stopped replica, and `SCHEDULED` lists on its next scheduled run.

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
await deployment.updateMarket('NEW_MARKET_ADDRESS');
```

== HTTP API

```bash
curl -s \
  -X PATCH \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"market": "NEW_MARKET_ADDRESS"}' \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/update-market | jq .
```

:::

## Update Requirements

Replace the node requirements a deployment's jobs are reserved on, or pass `null` to clear them, together with the market that serves them. A number is a minimum, a string or boolean must match exactly, and a list is any of its values; see [GPUs & Requirements](./reservations.md) for the metrics you can set. Every job listed from now on is reserved on a node that meets the new requirements.

The market works as when creating a deployment. Leave it out to post across markets: each job goes to the cheapest `PREMIUM` market with a node that meets the requirements. Pass a market to pin every job to it. Running jobs keep their hosts unless the market changes to another one: then a `RUNNING` deployment's jobs move to it as they do with [Update Market](#update-market).

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
// either GPU, in whichever premium market has a matching host, cheapest first
await deployment.updateRequirements({
  name: ['NVIDIA GeForce RTX 4090', 'NVIDIA GeForce RTX 5090'],
  ram_gb: 64,
  country: 'NL',
});

// pinned to one market
await deployment.updateRequirements({ name: 'NVIDIA GeForce RTX 5090' }, 'MARKET_ADDRESS');
```

== HTTP API

```bash
curl -s \
  -X PATCH \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"requirements": {"name": ["NVIDIA GeForce RTX 4090", "NVIDIA GeForce RTX 5090"], "ram_gb": 64, "country": "NL"}}' \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/update-requirements | jq .
```

:::

## Start a Deployment

Start an existing deployment that is in a draft or stopped state:

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
await deployment.start();
```

== HTTP API

```bash
curl -s \
  -X POST \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/start | jq .
```

:::

## Stop a Deployment

Stop a running deployment:

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
await deployment.stop();
```

== HTTP API

```bash
curl -s \
  -X POST \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  https://api.nosana.com/deployments/<deployment_id>/stop | jq .
```

:::

The response will contain a `status` (for example `"STOPPING"`) and an `updated_at` timestamp.

## Archive a Deployment

Archive a deployment to remove it from your active list while keeping history:

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
await deployment.archive();
```

== HTTP API

```bash
curl -s \
  -X POST \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  https://api.nosana.com/deployments/<deployment_id>/archive | jq .
```

:::

The response will include `status: "ARCHIVED"` when successful.

## Duplicate a Deployment

Create a copy of an existing deployment. The copy shares the source's vault, replicas, timeout, strategy, confidentiality and SSH keys, and starts from the source's active revision as its first revision. It is named `"<source name> (copy)"` unless `name` is given, and runs on the source's market unless `market` is given. It is created as a `DRAFT` unless `autostart` is set. The source deployment is left untouched. The body is optional.

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
const copy = await deployment.duplicate({ name: 'my-copy' }); // new DRAFT deployment
// pass `market` to run the copy on a different market, or omit the options entirely
await copy.start(); // the copy is a full deployment object
```

== HTTP API

```bash
curl -s \
  -X POST \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"name": "my-copy", "autostart": true}' \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/duplicate | jq .
```

:::

The response is the new deployment. In the SDK, `duplicate()` returns a full deployment object with the same methods as `get()`, so you can call `start()`, `updateReplicaCount()`, `stream()` and so on directly on the copy. Pass `autostart: true` to have the API start it for you instead, and `market` to place the copy on a different market than the source.

## Manage SSH Keys

Grant or revoke SSH access to a deployment's jobs. Keys are stored on the deployment (no new revision or restart) and injected into every job posted from then on. Running jobs are updated in place: a new key is authorized, and a removed key revoked, on their nodes at once. Check the returned `jobs` for any node that did not apply the change.

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');
const publicKey = 'ssh-ed25519 AAAA... you@example.com';

const { jobs } = await deployment.ssh.add(publicKey); // per running job: did its node accept the key?
const keys = await deployment.ssh.keys(); // now includes publicKey
await deployment.ssh.remove(publicKey);
```

== HTTP API

```bash
# List the keys
curl -s \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/ssh-keys | jq .

# Replace the complete set (an empty array revokes access)
curl -s \
  -X PATCH \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"public_keys": ["ssh-ed25519 AAAA... you@example.com"]}' \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/update-ssh-keys | jq .
```

:::

`add` and `remove` accept one key or a list, and identify a key by its type and material, so a differing comment neither adds a duplicate nor misses a removal. Both return the stored set plus `jobs`, one entry per running job, saying whether its node accepted the change. The HTTP API replaces the whole set in one call.

## Manage Persistent Volumes

Attach, update, list, or detach persistent S3 volumes on a confidential deployment without creating a new revision or restarting running jobs. Volumes are stored on the deployment (credentials are encrypted at rest and never returned in responses). Attaching one mounts it into every running job, and every job started afterwards has it in its job definition. Attaching names each operation the volume goes into and its `target` there, an absolute path in the container such as `/home/checkpoints`; there is no default location. The volume is mounted over whatever is at that path. `/`, `/proc`, `/sys` and `/dev` are reserved; `volumeTargetProblem(target)` from `@nosana/kit` says why a target would be refused before you send it.

:::tabs

== TypeScript SDK

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
const deployment = await client.api.deployments.get('YOUR_DEPLOYMENT_ID');

// Attach a persistent S3 volume and mount it into running jobs
const attached = await deployment.volumes.add({
  name: 'checkpoints',
  volume: {
    type: 's3',
    bucket: 'my-bucket/checkpoints',
    url: 'https://account.r2.cloudflarestorage.com',
    IAM: {
      REGION: 'auto',
      ACCESS_KEY_ID: process.env.S3_ACCESS_KEY_ID,
      SECRET_ACCESS_KEY: process.env.S3_SECRET_ACCESS_KEY,
    },
  },
  ops: [{ id: 'trainer', target: '/home/checkpoints', readonly: false }],
});

// List attached volumes (credentials redacted)
const volumes = await deployment.volumes.list();

// Update volume config or per-op targeting in place
await deployment.volumes.update('checkpoints', {
  ops: [{ id: 'trainer', target: '/home/checkpoints', readonly: true }],
});

// Detach and flush/unmount from running jobs
await deployment.volumes.remove('checkpoints');
```

== HTTP API

```bash
# List attached volumes (credentials redacted)
curl -s \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/volumes | jq .

# Attach a persistent S3 volume
curl -s \
  -X POST \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "checkpoints",
    "volume": {
      "type": "s3",
      "bucket": "my-bucket/checkpoints",
      "IAM": { "REGION": "us-east-1", "ACCESS_KEY_ID": "...", "SECRET_ACCESS_KEY": "..." }
    },
    "ops": [{ "id": "trainer", "target": "/home/checkpoints" }]
  }' \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/volumes | jq .

# Update an attached volume
curl -s \
  -X PATCH \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{"ops": [{"id": "trainer", "target": "/home/checkpoints", "readonly": true}]}' \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/volumes/checkpoints | jq .

# Detach a volume
curl -s \
  -X DELETE \
  -H "Authorization: Bearer $NOSANA_API_KEY" \
  https://api.nosana.com/deployments/YOUR_DEPLOYMENT_ID/volumes/checkpoints | jq .
```

:::

`add`, `update`, and `remove` return what happened in each running job in `jobs` (`mounted`, `already_mounted`, `unmounted`, `not_mounted`, or `failed`). `ops` is required on `add`: a volume is mounted only into the operations it names, at the path each gives.

## Pipe Multiple Deployment Operations (SDK Only)

The pipe function allows you to chain multiple actions on a deployment in a functional programming style. It can either create a new deployment or operate on an existing one.

```ts twoslash
import { createNosanaClient, NosanaNetwork } from '@nosana/kit';
declare const process: { env: Record<string, string> };
const client = createNosanaClient(NosanaNetwork.MAINNET, {
  api: { apiKey: process.env.NOSANA_API_KEY },
});
// ---cut---
// Create and execute multiple actions in sequence
const deployment = await client.api.deployments.pipe(
  {
    name: 'My Application',
    market: '7AtiXMSH6R1jjBxrcYjehCkkSF7zvYWte63gwEDBcGHq',
    replicas: 3,
    timeout: 300,
    strategy: 'SIMPLE',
    job_definition: {
      version: '0.1',
      type: 'container',
      meta: { trigger: 'api' },
      ops: [
        {
          type: 'container/run',
          id: 'my-application',
          args: {
            cmd: 'echo hello world',
            image: 'ubuntu',
          },
        },
      ],
    },
  },
  async (deployment) => {
    console.log('Starting deployment');
    await deployment.start();
  },
  async (deployment) => {
    console.log('Updating replicas');
    await deployment.updateReplicaCount(5);
  },
);

// Or operate on an existing deployment
const existing = await client.api.deployments.pipe(
  'existing-deployment-id',
  async (deployment) => {
    await deployment.start();
  },
  async (deployment) => {
    await deployment.stop();
  },
);
```

This example gets a deployment, updates its replica count and timeout, and then starts it in one composed call.

## Full API Reference

For all deployment endpoints and fields, consult the **[API Swagger reference](https://api.nosana.com/api/docs)**.
