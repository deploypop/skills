# DeployPop for Codex and Claude Code

**English** · [简体中文](README.zh-CN.md) · [CLI](https://github.com/deploypop/cli) · [Help](https://github.com/deploypop/skills/issues)

Turn a page on your computer into a link a friend can open. Check the files for free without signing in. Verify your email to sign up for free. You can publish 10 static sites and one backend app (Node.js or Go). Only Node.js supports managed databases. Published pages are public.

**Skill 0.8.1 upgrades automatically from 0.6.0 and later.** If you saw a reinstall prompt for 0.8.0, keep your existing installation. With updates enabled, the next scheduled check on use can go directly to 0.8.1. When publishing, review the settings your Node.js or Go app needs and confirm which values to send. The environment file stays on your computer.

## Install

Run this once in a terminal with Node.js 20+ and npm. It installs or updates the DeployPop skill for both assistants in your user account. Remove an agent name if you only use one.

```sh
npx -y skills add deploypop/skills -g -a codex claude-code -y
```

Open your project in a new session. Try a file check first.

> Use DeployPop to check this page. Tell me what would be uploaded. Don't publish it yet.

To authorize local edits, try this request.

> Use DeployPop to fix the publishing problems in this project. Preserve my changes and test mobile and desktop locally. Don't publish yet.

If you used **Copy for local AI** on the website, paste the task into your project chat. You can also attach `deploypop-repair.json` and ask the assistant to check the findings against your project and fix them. Keep the report outside the publish folder. The website does not control your assistant.

When the page is ready to share, try this request.

> Publish this page with DeployPop. Fix problems you can reproduce and retest. Let me review the files and approve public access in my browser.

Use a local desktop session with a browser and an unlocked system credential store. Enter your email code only on the local sign-in page. Review the target and file list before approving. The assistant returns a link once the public release passes verification. Visitors need no account.

Before uploading, the skill flags issues such as missing images and requests to localhost. After publishing, it uses Chrome on your computer to check the homepage at desktop and mobile widths. If Chrome is missing or the check fails, follow the diagnostic and recheck without uploading again. Test buttons and workflows separately.

## What automatic repair covers

Since 0.5.0, the skill guides your local coding assistant through source edits. A check-only request leaves the files alone. Review the changes and tests after repair. The assistant defaults to three rounds of local edits at most and stops when it lacks evidence or makes no progress. Each upload still requires your browser approval.

- For static sites, Chrome can render the homepage from an in-memory snapshot on your computer. The assistant checks resource paths, capitalization, script errors and mobile layout. Rendering runs page scripts, so only use it on trusted projects. Test external services and workflows separately.
- For Vite, Node.js and Go projects, the assistant uses the actual build or startup error to inspect the project and run appropriate tests.
- The assistant flags missing files, unknown endpoints, data migrations and permission issues. If a previous submission has an uncertain outcome, it checks the existing release before considering another upload.

## Update a Go app

Open the original module folder and ask DeployPop to check the files without uploading. For a project using Gin or other public dependencies, run `go mod tidy` and `go mod verify` in a trusted checkout. Review the changes and include both `go.mod` and `go.sum`. Module names and versions are visible to the configured proxy. Check with your host that the builder has a module proxy or preloaded dependencies. Local preflight cannot establish this. The hosted build profile downloads public modules via the official Go proxy. Self-hosted builders start offline. Skill 0.8.0 uses Go-specific CLI messages for dependency, build and startup failures.

When ready, ask for a public update. Confirm the existing app and files in the browser. Cancel if the page offers to create a new app. Check the current version at the original address and exercise a dynamic endpoint. A failed build can leave the previous version online. See the [Go guide](https://github.com/deploypop/cli/blob/main/docs/guide.zh-CN.md#go-update) for troubleshooting.

## Automatic updates

**Already using 0.5.0 or earlier?** Run the install command once more and open a new conversation. Starting with 0.6.0, the skill checks GitHub Releases on use at most once every 24 hours. No background service runs. Update checks send no project files, paths or login credentials.

- Compatible releases include instructions, troubleshooting, diagnostics, runtime and a pinned CLI lock. The loader verifies the signature and checks that the CLI starts before switching. Network or validation failures leave the working version available. The first CLI install needs a connection or a populated npm cache.
- Incompatible releases prompt you to reinstall. The entry point, trigger description, public key and global CLI remain unchanged. Every upload still requires approval. Updates never replay an upload.
- Ask your assistant to check the DeployPop version. Set `DEPLOYPOP_SKILL_AUTO_UPDATE=0` to keep using the cached version without checking for updates. For offline checks, also set `npm_config_offline=true` and use local operations only.
- Updates live in `~/.deploypop/skill-updates`. The following CLI ships with this release. Compatible updates can change the pinned version.

## How it works

The first check uses npm to fetch [deploypop@0.6.0](https://www.npmjs.com/package/deploypop/v/0.6.0) with install scripts disabled. It caches that version under `~/.deploypop/skill-cli`, outside your website. No global DeployPop install is needed. The check itself never uploads your project.

DeployPop maintains both [the CLI](https://github.com/deploypop/cli/releases/tag/v0.6.0) and this skill. The standalone installer uses npm ci with [locked versions and package integrity values](skills/deploypop/scripts/cli-lock.json). Only the browser confirmation authorizes uploading the selected files and creating or updating a public app.

Supports static folders with index.html, Vite and Node.js apps with a start script. Skill 0.7.0 also checks single-module Go projects locally. Ask for a Go preflight with DeployPop. Publishing requires a Go-enabled host. Go shares the Node.js slot and cannot use a managed database. Choose a single app folder. Remove secrets and private information before sharing. Use the [terminal workflow](https://github.com/deploypop/cli#quickstart) for a private server or a first import of existing data.

For installation issues, include your OS, Node.js version and a redacted error message. Never send login links, credentials or private files.
