# Install the Host Service

The host service runs your Nosana node as a system service. It keeps the node running across reboots,
updates itself and the node, and lets you watch and control the machine from
[host-beta.nosana.com](https://host-beta.nosana.com).

## Requirements

- Ubuntu 22.04, 24.04 or 26.04, or Debian 12 or 13, on x86-64. WSL is not supported.
- An NVIDIA driver, R550 or newer. Check it with `nvidia-smi`.
- At least 20 GB of free disk space; 100 GB or more for model images.

That is all you install yourself. The host service brings its own container runtime, so you do not
need Docker or Podman, and it installs the NVIDIA Container Toolkit and writes the CDI spec for your
GPUs when they are missing.

## Fresh install

1. Open [host-beta.nosana.com](https://host-beta.nosana.com), add a host and copy its install command. The
   token in it links the machine to your account and is valid for one hour.
2. Run it on the machine, as yourself:

```sh:no-line-numbers
curl -fsSL https://host-beta.nosana.com/install.sh | sh -s -- --token <token>
```

The script asks for your password and runs `sudo` itself. Do not put `sudo` in front of `sh`: on
Ubuntu 25.10 and newer that stops the install at its first question.

The host service creates a new node key at `/var/lib/nosana/node/nosana_key.json` and starts the node.
Back this key up: it holds your node's address and earnings.

```sh:no-line-numbers
sudo nosana-host node export
```

This copies the key to `~/nosana_key-<address>.json`; keep that file somewhere off the machine.

Running the install command again repairs the install and keeps the key and the link to your account.

## Move an existing node

If your node runs with `start.sh`, or in docker from the `nosana/nosana-node` image, the install
command above finds it and asks whether to move it to the host service. Answer yes: the node keeps its key,
and with it its address, registration and market. The install does not go on next to a node it does
not move, as both would use the GPU.

The host service downloads the node while your old node keeps running. A job that runs is finished first,
then the old node stops and the host service starts the node itself, so the node is offline only briefly.
The installer shows what the move waits for, and the host service finishes the move even if you close the
terminal. After the move the host service keeps the old node stopped, also if
something starts it again after a reboot, so stop and disable any service or script of your own that
runs `start.sh`.

Without a terminal, or to choose the key yourself, add it to the install command:

```sh:no-line-numbers
curl -fsSL https://host-beta.nosana.com/install.sh | sh -s -- --token <token> --import-key ~/.nosana/nosana_key.json
```

On a machine that already runs the host service, `sudo nosana-host node import <key file>` does the same,
and also replaces its node key with another one; the key it had is backed up to your home
folder.

Check that it worked:

```sh:no-line-numbers
nosana-host status
```

The node address must be the one you had. Follow the node with `nosana-host logs node -f`.

::: tip Going back
The move copies your key and leaves `~/.nosana` and the old setup untouched. To go back, run
`sudo nosana-host uninstall` first, then start your node again as before.
:::

## Everyday use

The install adds you to the `nosana` group, so after you log in again these commands need no `sudo`:

```sh:no-line-numbers
nosana-host status                       # node, GPU, disk, wallet, health checks and updates
nosana-host logs node -f                 # the node's log; also: agent, podman, or a job's ID
nosana-host node start|stop|restart
nosana-host doctor                       # the health checks, and how to fix what fails
nosana-host doctor --fix all             # apply every fix the host service has
nosana-host register                     # the node's email and contact details
nosana-host runtime df|prune             # disk used by images and containers, and free what nothing uses
nosana-host reboot                       # reboot once the node is between jobs
nosana-host config set auto-update off   # updates then wait until you run: nosana-host update
sudo nosana-host node export             # back up the node key
sudo nosana-host node attach             # the node's own terminal; Ctrl+C leaves it running
sudo nosana-host uninstall
```

The same controls are on your host's page at [host-beta.nosana.com](https://host-beta.nosana.com), with
the health checks and their fixes, benchmarks, jobs, uptime and earnings.

## Updates

The host service updates itself in place without stopping the node. A new node image or container
runtime waits until the node is between jobs. Turn automatic updates off with
`nosana-host config set auto-update off` or on the host's page; the page then shows when an update is
available.
