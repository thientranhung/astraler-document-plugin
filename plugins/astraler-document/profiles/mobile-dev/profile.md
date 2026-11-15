# Profile: mobile-dev

## For {#for}

Developers who build and ship a mobile app (iOS, Android, or one cross-platform codebase), and the QA people who test it. The pages describe the app as it is in the code, and each feature's dev spec says how a requirement is built on each platform.

## Company standard {#standard}

When the `astraler-knowledge` MCP server answers, search it with scope `company` for dev specs and for the mobile project document structure, and read what it names for dev specs before writing one. Where it has a dev-spec template, it replaces the shapes below; the rules of the target repo still come first. When it has none or does not answer, use this profile as written.

What the company standard already fixes: dev specs are written per platform (iOS specs and Android specs are separate documents) and cite the `REQ-` ids of the PRD they implement (PRD Guideline and Template). The documents to read before a dev spec are the feature-flag payload convention, flags versus remote config, and the product naming convention; for tracking, the data taxonomy and the events and properties template.

## Page set {#page-set}

| Group | Page | Type | Read from |
|---|---|---|---|
| Start | What the app is, with reading paths by role | explanation | README, app entry points |
| Start | Build and run the app | tutorial | build files (Xcode project, Gradle, pubspec, package.json), schemes and flavors, `.env.example` |
| Concepts | Glossary | reference | names in code, UI and the PRD |
| Architecture | Modules, navigation, state and data layer (the one app diagram) | explanation | code |
| Reference | Screens: screen code, the code that implements it, its requirements | reference | navigation code, PRD |
| Reference | Backend calls: each endpoint the app calls, from where, how errors are shown | reference | API client code; link to the backend docs |
| Reference | Feature flags and remote config: key, payload, default, who reads it | reference | flag and remote-config code |
| Reference | Analytics events the app sends: name, properties, where it fires | reference | analytics calls; the tracking plan |
| Specs | One dev spec per feature and platform | how-to | PRD, code |
| Operations | Release: versioning, build and signing steps (no secrets), store submission | how-to | CI files, fastlane or Gradle tasks, store checklists |
| Project | Open points, changelog | reference | gathered from all pages |

A dev spec carries `spec: <feature>` and `platform: ios | android | both` in its frontmatter. `both` is for one cross-platform codebase; two native apps get one spec each.

Before planning, take stock of the code: targets and flavors, modules, screens and their navigation routes, API clients, flag and remote-config keys, analytics event names, each with the file it was found in.

## Writing order {#order}

The frame first: home page, glossary, open points. Then build and run, architecture, screens, backend calls, flags and remote config, analytics events, then the dev specs feature by feature, release last.

## Reading paths {#reading-paths}

| Role | Read in this order |
|---|---|
| New iOS or Android developer | Build and run → Architecture → Screens → Backend calls |
| Developer starting a feature | The PRD → its dev spec → Feature flags and remote config → Analytics events |
| QA testing a release | Release → the dev specs in the release → Analytics events |

## Sources of truth {#sources}

The app's code and build files. The requirement documents for what a feature must do, by `REQ-` id. A value the code does not hold, and a reason the PRD does not give, is marked to confirm.

Settings on the `mobile-dev` entry of `profiles`, all optional: `pages` (globs under the docs folder), `requirements` (files in the repo holding the requirement documents; when set, every dev spec must cite one), `requirementPattern` (default `\bREQ-\d+\b`).

## Readers {#readers}

- new iOS developer: build the app and change the copy of one named screen
- Android developer: ship one named feature behind its flag, from its dev spec
- QA: check that one named feature sends the events its spec lists

## Review against {#review}

The Codex review checks these pages against the code and, for the ids they cite, the requirement documents. doc-check runs the mobile-dev rules: requirement ids exist (`mobile-dev-requirement-unknown`), a dev spec names its platform (`mobile-spec-platform`), cites a requirement when requirement documents are configured (`mobile-spec-requirement`), and is the only spec for its feature and platform (`mobile-spec-duplicate`).
