# 发布 DeployPop Skill

在干净的检出中审核准备发布的全部变更，尤其是动态指南、诊断模块、运行入口和锁文件。更新 scripts/version.json 的稳定版本号，保持与 GitHub Release 标签一致。启动器、发现描述、签名公钥或更新协议变更后，旧版需要手动重装。不要用同一版本号替换已发布的内容。

1. 在临时 HOME 中检查首次安装、缓存复用和离线预览。在可信环境运行 DEPLOYPOP_SKILL_AUTO_UPDATE=0 TEST_CHROME=1 node --test test/*.test.mjs。
2. 从已审核的标签构建。运行 node tools/release.mjs /path/to/private-key /outside/repo/deploypop-skill.json。涉及权限、破坏性变化或不兼容行为时追加 --manual。私钥为与 scripts/release.pub 对应的 Ed25519 PKCS#8 文件，只允许所有者读取，始终保存在仓库外。丢失或泄露时须手动分发使用新公钥的入口。
3. 将 deploypop-skill.json 附到对应的 GitHub Release，再发布为 Latest。下载公开附件，比对构建文件并用 inspect 校验签名。用早期兼容安装验证 guide、version 和 preview。不要用真实用户项目进行发布测试。
4. 如果需要回退，使用更高的修订号签发上一个正常版本的内容。客户端不会自动降级。旧版入口只能靠用户手动安装，更新不会覆盖用户的全局 CLI。
