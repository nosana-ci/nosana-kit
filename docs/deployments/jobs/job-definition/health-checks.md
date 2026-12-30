---
title: Health Checks
---

# Health Checks

In this section we will go through the steps of creating an image with the health check functionality. The health check functionality is available in the job definition to provide you an interface to check the liveliness of your service. In this example it is implemented using a simple Node.JS HTTP server, that will return an HTTP response with status code 200, and a simple json.

```json
{
  "version": "0.1",
  "type": "container",
  "meta": {
    "trigger": "cli"
  },
  "ops": [
    {
      "type": "container/run",
      "id": "nginx",
      "args": {
        "cmd": [],
        "image": "nginx",
        "expose": [
          {
            "port": 80,
            "health_checks": [
              {
                "type": "http",
                "path": "/",
                "method": "GET",
                "expected_status": 200,
                "continuous": true
              }
            ]
          }
        ]
      }
    }
  ]
}
```

the health check is per port and can have multiple health checks per port.

## Setting Up a Project Folder to use to show health check functionality

```json
my-local-healthcheck/
├── Dockerfile
├── index.js
```

```javascript
// index.js
const http = require('http');

const server = http.createServer((req, res) => {
  if (req.url === '/health' && req.method === 'GET') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'healthy' }));
  } else {
    res.writeHead(404);
    res.end();
  }
});

server.listen(8080, () => {
  console.log('Server running on http://localhost:8080');
});
```

This is the `index.js` file where we create a server that exposes the `/health` endpoint to be used for the health check.

```docker
FROM node:18-alpine

WORKDIR /app
COPY index.js .

EXPOSE 8080

CMD ["node", "index.js"]
```

This is the Dockerfile that will be used to build the image for the Job Definition.

```docker
docker build -t my-local-image .
```

This command will build the image, which can then be used in the Job Definition.

So after creating the image and building it, it can now be used in the Job Definition.

```json
{
  "version": "0.1",
  "type": "container",
  "meta": {
    "trigger": "cli"
  },
  "ops": [
    {
      "type": "container/run",
      "id": "local-check",
      "args": {
        "cmd": [],
        "image": "my-local-image",
        "expose": [
          {
            "port": 8080,
            "health_checks": [
              {
                "type": "http",
                "path": "/health",
                "method": "GET",
                "expected_status": 200,
                "continuous": true
              }
            ]
          }
        ]
      }
    }
  ]
}
```

This is the Job Definition for running the image. The health check targets the `/health` path using the HTTP protocol and `GET` method. This endpoint is called at regular intervals to confirm liveliness.

## Continuous checks

A check with `continuous: false` only gates startup: the service counts as up once every check on the port passes, and the check stops there. A check with `continuous: true` keeps probing from then on, and takes these optional settings:

| Field | Default | Meaning |
| --- | --- | --- |
| `interval_seconds` | `30` | Seconds between probes. |
| `timeout_seconds` | `20` | Seconds one probe may take before it counts as failed. |
| `failure_threshold` | `1` | Probes in a row that must fail before the service counts as down. |
| `restart_on_failure` | `false` | Restart the container once the service counts as down. |
| `max_restarts` | no limit | Most health-triggered restarts of the container. |

While the service counts as down its endpoint shows as offline, and it shows as online again on the first probe that passes. A `failure_threshold` above `1` keeps a single slow answer or network blip from taking it offline, or from restarting it.

### The check that routes deployment traffic

On a deployment, the gateway also probes one check per port to decide whether to send this replica traffic: the first continuous `GET` check expecting `200`, or without one, the first such startup-only check. It uses that check's `interval_seconds`, `timeout_seconds` and `failure_threshold`, with defaults of `5`, `3` and `1` for any left out. On an `INFINITE` deployment, a replica the gateway keeps out of rotation for more than about a minute is stopped and replaced.

So point that check at an endpoint that answers only once the service can serve, and give it a `failure_threshold` that rides out the stalls your workload has. With these checks, `/readiness` has to fail four probes in a row, about two minutes, before the replica leaves rotation:

```json
"health_checks": [
  {
    "type": "http",
    "path": "/startup",
    "method": "GET",
    "expected_status": 200,
    "continuous": false
  },
  {
    "type": "http",
    "path": "/readiness",
    "method": "GET",
    "expected_status": 200,
    "continuous": true,
    "interval_seconds": 30,
    "timeout_seconds": 10,
    "failure_threshold": 4
  }
]
```
