---
title: Deploy
sidebar_position: 1
status: draft
updated: 2026-11-14
---

A how-to: roll out a new version of the service.

## Setup

The manifest is [deploy/x.yaml](../../deploy/x.yaml). Replace <service> with the deployment name
before you apply it. Inside a code span, `kubectl rollout status deploy/<service>` is fine.

## Roll out

Follow the checks in [the internal notes](../internal/notes.md) and
the [rollback section](#roll-back-missing).

## Setup

Run the same steps again for the second region.
