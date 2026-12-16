# Troubleshooting Guide

Start with the health checks. The host service runs them all the time and shows them on the Health tab of
your host's page at [host-beta.nosana.com](https://host-beta.nosana.com), with a Fix button where it can
fix the problem itself. On the machine:

```sh:no-line-numbers
nosana-host doctor             # the checks, and how to fix what fails
nosana-host doctor --fix all   # apply every fix there is
```

The logs tell you the rest:

```sh:no-line-numbers
nosana-host logs node -f       # the node
nosana-host logs agent -f      # the host service
nosana-host logs podman -f     # the container runtime
```

## Installing

::: warning The install stops at its first question
::: details Solution
The command was run with `sudo` in front of `sh`. Run it as yourself, `... | sh -s -- --token <token>`: the
script runs `sudo` itself.
:::

::: warning claim token expired
::: details Solution
An install token is valid for one hour and one host. Add the host again on
[host-beta.nosana.com](https://host-beta.nosana.com) for a new install command.
:::

::: warning The install stops because a node already runs on this machine
::: details Solution
A node from `start.sh` or docker uses the GPU. Answer yes when the install asks to move it, or see
[Move an existing node](/hosts/host-service#move-an-existing-node).
:::

::: warning the CLI is for root and the nosana group
::: details Solution
The install added you to the `nosana` group. Log out and in again, or use `sudo` until then.
:::

::: warning the host service is not running
::: details Solution
Check `systemctl status nosana-host` and `nosana-host logs agent`. Running the install command again
repairs the install.
:::

## Health checks

### NVIDIA GPU and driver

::: warning NVIDIA GPU: the driver did not answer
::: details Solution
Check `nvidia-smi`. If it fails right after a driver update, reboot. If `nvidia-smi` is not found, install
the NVIDIA driver (R550 or newer) for your distribution, then reboot.
:::

::: warning NVIDIA driver: older than R550
::: details Solution
Upgrade the driver to R550 or newer, then reboot.
:::

::: warning NVIDIA Container Toolkit, or CDI spec for GPUs, is missing
::: details Solution
The host service installs the toolkit and writes the CDI spec: press Fix on the Health tab, or run
`nosana-host doctor --fix ctk`. Both need a working driver first.
:::

::: warning nvidia-persistenced: not running
::: details Solution
Press Fix, or run `sudo systemctl enable --now nvidia-persistenced`.
:::

### Container runtime

::: warning Podman service fails
::: details Solution
Press Fix, or run `nosana-host runtime restart`. Your containers survive it. If it keeps failing, look at
`nosana-host logs podman`.
:::

::: warning Firewall: containers have no network
::: details Solution
Docker or ufw drops forwarded traffic, and the containers' rules are in nftables. Press Fix, or run
`nosana-host doctor --fix firewall`: it installs `iptables`, which the runtime then shares with them.
:::

::: warning Free disk space is low
::: details Solution
`nosana-host runtime df` shows what images and containers use, and `nosana-host runtime prune` removes
what nothing uses. The node needs at least 20 GB free; 100 GB or more for model images.
:::

### Network and system

::: warning Node reachable at its public domain: fails
::: details Solution
The node runs, but jobs cannot reach it. Look for tunnel errors in `nosana-host logs node`; a node restart
usually sets it up again. All outgoing ports must be open.
:::

::: warning Solana RPC reachable: fails
::: details Solution
The node cannot read the chain. Check that the machine can make outgoing HTTPS requests, or wait if the
RPC itself is down.
:::

::: warning System clock is off
::: details Solution
Press Fix, or run `sudo timedatectl set-ntp true`.
:::

::: warning cgroup v2: cgroup v1 or hybrid mode
::: details Solution
Boot with `systemd.unified_cgroup_hierarchy=1` on the kernel command line.
:::

## The node

::: warning Needs SOL
::: details Solution
The node wallet pays small Solana fees and needs at least 0.005 SOL. Send SOL to the node address that
`nosana-host status` shows.
:::

::: warning Waiting for registration
::: details Solution
The node waits for your email and the Participation Agreement. Register on your host's page, or run
`nosana-host register`.
:::

::: warning Host service offline
::: details Solution
The host's page has had no heartbeat for a while. The node may still be running. On the machine, check
`systemctl status nosana-host` and `nosana-host logs agent`, and that it can reach the internet. Running
the install command again repairs the install.
:::

## With start.sh

These apply to the [previous setup](/hosts/grid-run) only. [Moving to the host service](/hosts/host-service#move-an-existing-node)
avoids them.

::: warning The command 'docker' could not be found.
::: details Solution
Install Docker with the [Docker installation guide for Linux](https://docs.docker.com/engine/install/).
:::

::: warning Error: setting up CDI devices: unresolvable CDI devices nvidia.com/gpu=all
::: details Solution
Install and configure the NVIDIA Container Toolkit as in the
[start.sh guide](/hosts/grid-run#guide-to-install-nvidia-container-toolkit).
:::

Still stuck? Ask in our [Discord](https://discord.gg/nosana-ai).
