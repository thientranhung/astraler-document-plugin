# Page shapes: mobile-dev

Shapes for the pages listed in [profile.md](profile.md). Frontmatter, the home page, open points and the changelog are in [../common.md](../common.md).

## Build and run the app (tutorial)

The reader ends with the app running on a simulator or device, signed in or on its first screen. One path, no alternatives.

```markdown
## Before you start {#before-you-start}
<Tools and versions from the repo: Xcode, JDK, Android SDK, Node, Flutter; where each is pinned.>

## Get the code and its dependencies {#dependencies}
## Configure {#configure}
<Only what is needed to start: the scheme or flavor, the environment file. Never a secret; say where the team keeps them.>

## Run {#run}
## When it does not build {#troubleshooting}
<Symptom, cause, fix, for failures that follow from the code.>
```

## Architecture (explanation)

```markdown
## Modules {#modules}
<The one app diagram: modules or features and their dependencies.>

## Navigation {#navigation}
## State and data {#state}
<Where state lives, how data reaches a screen, caching and offline behaviour.>

## Third-party SDKs {#sdks}
<Analytics, crash reporting, purchases, ads: what each is used for.>
```

## Screens (reference)

```markdown
| Screen | Code | Implemented in | Requirements |
|---|---|---|---|
| S-1 Sign in | `SignInView` | `ios/App/SignIn/` | REQ-1 |
```

## Feature flags and remote config (reference)

```markdown
| Key | Kind | Payload | Default | Read in | Requirement |
|---|---|---|---|---|---|
| `add_plant_v2` | flag | `{ "variant": "a" }` | off | `AddPlantView` | REQ-2 |
```

A default the code does not set is marked to confirm.

## Analytics events (reference)

```markdown
| Event | Properties | Fires when | Sent from |
|---|---|---|---|
| `plant_added` | `interval_days` | the user saves a new plant | `AddPlantViewModel` |
```

Event names are copied from the code exactly, in a code span. An event the tracking plan lists and the code never sends is an open point.

## Dev spec (how-to)

Frontmatter also has `spec: <feature>` and `platform: ios | android | both`. One feature, one platform.

```markdown
Implements: REQ-2, REQ-3 (<link to the PRD>)

## What changes {#changes}
<Screens, modules and files touched, as a list.>

## How {#approach}
<The approach in steps; decisions and their reasons. A reason not in the PRD or the code is marked to confirm.>

## Flags and remote config {#flags}
## Events {#events}
## Edge cases {#edge-cases}
<From the PRD's Non-goals and edge-case notes, and from the code.>

## How to test {#testing}
<Steps QA can follow, with the expected result for each requirement.>
```

## Release (how-to)

```markdown
## Versioning {#versioning}
## Build and sign {#build}
<Steps and the CI job that runs them. Never a key or password; say where they are kept.>

## Submit to the stores {#submit}
<Link to the team's submission checklist.>
```
