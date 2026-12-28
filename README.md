# DeployPop for Codex and Claude Code

**English** · [简体中文](README.zh-CN.md) · [CLI](https://github.com/deploypop/cli) · [Help](https://github.com/deploypop/skills/issues)

Turn a page on your computer into a link a friend can open. Check the files for free without signing in. Verify your email to sign up for free. You can publish 10 static sites and one Node.js app with an optional database. Published pages are public.

## Install

Run this once in a terminal with Node.js 20+ and npm. It installs or updates the DeployPop skill for both assistants in your user account. Remove an agent name if you only use one.

```sh
npx -y skills add deploypop/skills -g -a codex claude-code -y
```

Open your project in a new session. Try a file check first.

> Use DeployPop to check this page. Tell me what would be uploaded. Don't publish it yet.

When the page is ready to share, ask:

> Publish this page with DeployPop. Let me review the files and approve public access in my browser.

Use a local desktop session with a browser and an unlocked system credential store. Enter your email code only on the local sign-in page. Review the target and file list before approving. The assistant returns a link once the public release passes verification. Visitors need no account.

Before uploading, the skill flags issues such as missing images and requests to localhost. After publishing, it uses Chrome on your computer to check the homepage at desktop and mobile widths. If Chrome is missing or the check fails, follow the diagnostic and recheck without uploading again. Test buttons and workflows separately.

## How it works

The first check uses npm to fetch [deploypop@0.4.0](https://www.npmjs.com/package/deploypop/v/0.4.0) with install scripts disabled. It caches that version under `~/.deploypop/skill-cli`, outside your website. No global DeployPop install is needed. The check itself never uploads your project.

DeployPop maintains both [the CLI](https://github.com/deploypop/cli/releases/tag/v0.4.0) and this skill. The standalone installer uses npm ci with [locked versions and package integrity values](skills/deploypop/scripts/cli-lock.json). Only the browser confirmation authorizes uploading the selected files and creating or updating a public app.

Supports static folders with index.html, Vite and Node.js apps with a start script. Choose a single app folder. Remove secrets and private information before sharing. Use the [terminal workflow](https://github.com/deploypop/cli#quickstart) for a private server or a first import of existing data. Re-run the install command for updates.

For installation issues, include your OS, Node.js version and a redacted error message. Never send login links, credentials or private files.
