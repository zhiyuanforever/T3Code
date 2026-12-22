# 项目规则

## 修改后自动上传到 GitHub（必须遵守）

每次修改本项目的文件后，在回复用户之前必须：

1. 确认改动能正常运行（例如游戏页面能打开、逻辑没有报错）。
2. 只暂存本次修改的文件，并用中文写清楚提交说明，然后提交：
   `git add <改动的文件>` → `git commit -m "<中文说明>"`
3. 推送到 GitHub：`git push origin main`
   （本仓库已配置 post-commit 钩子，提交后会自动推送；如果钩子没有推送成功，必须手动执行推送。）
4. 用 `git status -sb` 确认显示 `## main...origin/main` 且没有 ahead，说明本地与远程一致。
5. 在回复中告诉用户：已上传，以及提交编号（短哈希）。

如果推送失败（例如 403 权限错误、网络问题），不要强制推送（禁止 `git push --force`），把错误原因和解决办法告诉用户。

仓库地址：https://github.com/zhiyuanforever/T3Code
