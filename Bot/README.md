# 私人通知 Bot 后端

一个只响应主人的 Telegram bot 后端（Python 标准库，零依赖）。

功能：/status 状态汇总、/morning 早报（每天 09:00 自动推送）、
防私信拦截通知带「放行 / 拉黑」按钮、常驻快捷键盘。

## 使用

1. 用 BotFather 建 bot，拿到 token，写入同目录 `token.txt`（一行，不要提交到仓库）。
2. 把 `bot.py` 里的 `OWNER_ID` 改成你自己的 Telegram 数字 ID。
3. 按需改状态接口地址（示例里是 example.com 占位）。
4. 运行：`python3 bot.py`（建议用 systemd 托管）。

拦截通知通过同目录 `notify_queue.jsonl` 队列文件接入，
按钮动作写回 `actions.jsonl`，由外部程序（如 PagerMaid 插件）消费。
