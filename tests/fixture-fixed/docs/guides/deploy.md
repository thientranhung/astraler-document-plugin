---
title: Deploy
sidebar_position: 1
status: draft
updated: 2026-11-14
owner: platform team
---

A how-to: roll out a new version of the service.

## Setup {#setup}

The manifest is [deploy/x.yaml](../../deploy/x.yaml). Replace `<service>` with the deployment name
before you apply it. Inside a code span, `kubectl rollout status deploy/<service>` is fine.

## Roll out {#roll-out}

Follow the release checklist kept by the platform team, and see
the [setup section](#setup).

## Second region {#second-region}

Run the same steps again for the second region.
