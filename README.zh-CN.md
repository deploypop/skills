# 用 Codex 或 Claude Code 发布网页

[English](README.md) · **简体中文** · [终端用法](https://github.com/deploypop/cli/blob/main/docs/README.zh-CN.md) · [反馈问题](https://github.com/deploypop/skills/issues)

把电脑上的网页变成朋友能打开的网址。不登录也能检查文件。首次验证邮箱即可免费注册。每个账号可发布 10 个静态网页和 1 个可带数据库的 Node.js 应用，发布后任何人都能打开网页。

## 安装

需要 Node.js 20 或更高版本和 npm。在终端执行一次，给当前用户的 Codex 和 Claude Code 安装或更新 DeployPop。只用一个助手时，可删掉另一个的名称。

```sh
npx -y skills add deploypop/skills -g -a codex claude-code -y
```

在作品目录开启新对话。先试一句。

> 用 DeployPop 检查这个网页，告诉我哪些文件会上传。先别发布。

确认材料适合公开后，再说一句。

> 用 DeployPop 帮我发布这个网页，等我在浏览器核对文件并确认公开。

请使用同一台电脑上的浏览器和已解锁的系统凭据库。验证码只在自动打开的本机登录页输入。确认目标和文件清单后才会上传。公网版本核验通过，助手会给出网址。访客无需登录。

发布前会提示缺图和依赖本机的接口等常见问题。发布后用本机 Chrome 检查桌面和手机宽度下的首页。未安装 Chrome 或检查未通过时，先按提示复查，无需重复上传。按钮和业务流程仍需单独验证。

## 运行方式

首次检查时，技能通过 npm 获取 [deploypop@0.4.0](https://www.npmjs.com/package/deploypop/v/0.4.0)，禁用安装脚本。程序缓存在用户目录 `~/.deploypop/skill-cli` 下，无需全局安装 DeployPop。检查阶段不会上传作品。

DeployPop 同时维护[配套 CLI](https://github.com/deploypop/cli/releases/tag/v0.4.0) 和此技能。独立安装时 npm ci 按[锁文件](skills/deploypop/scripts/cli-lock.json)核对各包的版本与完整性。只有在本机浏览器确认后，才会上传所选文件并创建或更新公开应用。

支持含 index.html 的静态网页、Vite 项目和有 start 脚本的 Node.js 应用。请选中单个项目，移除凭据和私人资料。使用私有服务或首次迁移已有数据库时，请走[终端流程](https://github.com/deploypop/cli/blob/main/docs/README.zh-CN.md)。更新技能可重新运行安装命令。

反馈问题时请说明操作系统、Node.js 版本和脱敏后的报错。请勿发送登录链接、验证码或私人文件。
