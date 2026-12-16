#!/usr/bin/env python3
"""私人 Telegram 通知 bot 后端：只响应主人。
配置见同目录 README，token 放在 token.txt（不要提交到仓库）。"""
import json, os, subprocess, sys, time, urllib.request, uuid

OWNER_ID = 0  # 改成你自己的 Telegram 数字 ID
BASE = os.path.dirname(os.path.abspath(__file__))
OFFSET_FILE = os.path.join(BASE, "offset.json")
FILES = os.path.join(BASE, "files")
START_TS = time.time()


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a):
        raise RuntimeError("redirect refused")

OPENER = urllib.request.build_opener(NoRedirect())

TOKEN_FILE = os.path.join(BASE, "token.txt")
def api(method, params=None, file_field=None, file_path=None, timeout=35):
    token = open(TOKEN_FILE).read().strip()
    url = f"https://api.telegram.org/bot{token}/{method}"
    params = params or {}
    if file_path:
        boundary = uuid.uuid4().hex
        body = b""
        for k, v in params.items():
            body += (f"--{boundary}\r\nContent-Disposition: form-data; "
                     f'name="{k}"\r\n\r\n{v}\r\n').encode()
        fname = os.path.basename(file_path)
        body += (f"--{boundary}\r\nContent-Disposition: form-data; "
                 f'name="{file_field}"; filename="{fname}"\r\n'
                 "Content-Type: application/octet-stream\r\n\r\n").encode()
        body += open(file_path, "rb").read() + f"\r\n--{boundary}--\r\n".encode()
        req = urllib.request.Request(url, data=body, headers={
            "Content-Type": f"multipart/form-data; boundary={boundary}"})
    else:
        req = urllib.request.Request(
            url, data=json.dumps(params).encode(),
            headers={"Content-Type": "application/json"})
    with OPENER.open(req, timeout=timeout) as resp:
        return json.load(resp)

def send_text(chat_id, text, keyboard=None):
    p = {"chat_id": chat_id, "text": text}
    if keyboard:
        p["reply_markup"] = {"inline_keyboard": keyboard}
    return api("sendMessage", p)

MENU = [[{"text": "📊 状态", "callback_data": "status"},
         {"text": "🌅 早报", "callback_data": "morning"}]]

def http_json(url, timeout=10):
    last = None
    for _ in range(5):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "notify-bot"})
            with OPENER.open(req, timeout=timeout) as resp:
                return json.load(resp)
        except Exception as exc:
            last = exc
            time.sleep(2)
    raise last

def status_text():
    lines = ["🐱 大橘通知中心 · 状态", ""]
    try:
        active = subprocess.run(["systemctl", "is-active", "pagermaid"],
                                capture_output=True, text=True, timeout=5).stdout.strip()
        lines.append(f"{'✅' if active == 'active' else '❌'} PagerMaid：{active}")
    except Exception:
        lines.append("⚠️ PagerMaid：查不到")
    try:
        v = http_json("https://example.com/vps-status.json")
        mem = v["mem_used"] * 100 // v["mem_total"]
        disk = v["disk_used"] * 100 // v["disk_total"]
        lines.append(f"🖥 伦敦 VPS：CPU {v['cpu_pct']}% · 内存 {mem}% · 磁盘 {disk}%")
        used = (v["rx_month"] + v["tx_month"]) / 1073741824
        lines.append(f"📶 本月流量：{used:.1f} GB / 2 TB")
    except Exception:
        lines.append("⚠️ 伦敦 VPS：状态拉取失败")
    try:
        src = http_json("https://ipa.example.com/api/apps?per_page=1")
        n = src.get("total", len(src.get("apps", [])))
        lines.append(f"📱 IPA 收藏站：在线 · {n} 个应用")
    except Exception:
        lines.append("⚠️ IPA 收藏站：访问失败")
    up = int(time.time() - START_TS)
    lines.append(f"🤖 bot 后端：已运行 {up // 3600} 小时 {(up % 3600) // 60} 分")
    return "\n".join(lines)

def handle(chat_id, cmd):
    if cmd in ("/start", "/help"):
        send_text(chat_id, "🐱 私人通知中心\n主人的私人投递箱。\n\n"
                           "/status 查状态", MENU)
    elif cmd == "/status":
        send_text(chat_id, status_text(), MENU)
    else:
        send_text(chat_id, "没听懂 🐱 用 /status /morning 试试", MENU)

def main():
    try:
        api("setMyCommands", {"commands": [
            {"command": "status", "description": "查 PagerMaid / VPS / IPA 站状态"},
            {"command": "morning", "description": "看今日早报"},
            {"command": "help", "description": "帮助"}]})
    except Exception as exc:
        print("setMyCommands failed:", repr(exc), flush=True)
    offset = 0
    try:
        offset = json.load(open(OFFSET_FILE))["offset"]
    except Exception:
        pass
    print("notify-bot polling, offset", offset, flush=True)
    while True:
        try:
            resp = api("getUpdates", {"offset": offset, "timeout": 25,
                                      "allowed_updates": ["message", "callback_query"]},
                       timeout=40)
            for upd in resp.get("result", []):
                offset = upd["update_id"] + 1
                json.dump({"offset": offset}, open(OFFSET_FILE, "w"))
                msg = upd.get("message")
                cb = upd.get("callback_query")
                if cb:
                    if cb["from"]["id"] != OWNER_ID:
                        continue
                    try:
                        api("answerCallbackQuery", {"callback_query_id": cb["id"]})
                    except Exception:
                        pass
                    data = cb.get("data", "help")
                    if ":" in data:
                        action, uid = data.split(":", 1)
                        with open(os.path.join(BASE, "actions.jsonl"), "a",
                                  encoding="utf-8") as f:
                            f.write(json.dumps({"action": action, "uid": int(uid)}) + "\n")
                        label = "✅ 已放行" if action == "allow" else "🚫 已拉黑"
                        try:
                            api("editMessageText", {
                                "chat_id": cb["message"]["chat"]["id"],
                                "message_id": cb["message"]["message_id"],
                                "text": cb["message"].get("text", "") + f"\n\n{label}"})
                        except Exception:
                            pass
                    else:
                        handle(cb["message"]["chat"]["id"], "/" + data)
                elif msg and msg.get("text"):
                    if msg["from"]["id"] != OWNER_ID:
                        continue  # 只响应主人
                    raw = msg["text"].strip()
                    handle(msg["chat"]["id"],
                           raw if raw in TEXT_CMDS else raw.split()[0].split("@")[0])
        except Exception as exc:
            print("poll error:", repr(exc), flush=True)
            time.sleep(5)


# --- 扩展：快捷键盘 / 早报 / 拦截通知按钮 ---
import datetime, threading
try:
    from zoneinfo import ZoneInfo
    CST = ZoneInfo("Asia/Shanghai")
except Exception:
    CST = datetime.timezone(datetime.timedelta(hours=8))

REPLY_KB = {"keyboard": [[{"text": "📊 状态"}, {"text": "🌅 早报"}]],
            "resize_keyboard": True, "is_persistent": True}
TEXT_CMDS = {"📊 状态": "/status", "🌅 早报": "/morning"}


def morning_text():
    now = datetime.datetime.now(CST)
    week = "一二三四五六日"[now.weekday()]
    lines = [f"🌅 大橘早报 · {now:%m月%d日} 星期{week}", ""]
    # IPA 站：总数 + 近24小时新增
    try:
        d = http_json("https://ipa.example.com/api/apps?per_page=3")
        cutoff = time.time() - 86400
        fresh = [a for a in d["apps"] if a.get("updated_at", 0) >= cutoff]
        lines.append(f"📱 IPA 收藏站：共 {d['total']} 个应用" + (f"，近24小时更新：" if fresh else ""))
        for a in fresh[:5]:
            lines.append(f"　· {a['name']} {a['version']}")
    except Exception:
        lines.append("📱 IPA 收藏站：数据拉取失败")
    # 私信拦截统计
    try:
        st = json.load(open("/path/to/PagerMaid-Pyro/data/antidm/state.json"))
        lines.append(f"🚫 私信拦截：{'开启' if st.get('enabled', True) else '关闭'} · "
                     f"熟人 {len(st.get('known', []))} · 白名单 {len(st.get('allow', []))} · "
                     f"拉黑 {len(st.get('deny', []))} · 待验证 {len(st.get('pending', {}))}")
    except Exception:
        pass
    # VPS 概览
    try:
        v = http_json("https://example.com/vps-status.json")
        used = (v["rx_month"] + v["tx_month"]) / 1073741824
        lines.append(f"🖥 伦敦 VPS：已运行 {v['uptime'] // 86400} 天 · 本月流量 {used:.1f} GB / 2 TB")
    except Exception:
        lines.append("🖥 伦敦 VPS：数据拉取失败")
    # 服务状态一行
    try:
        active = subprocess.run(["systemctl", "is-active", "pagermaid"],
                                capture_output=True, text=True, timeout=5).stdout.strip()
        lines.append(f"{'✅' if active == 'active' else '❌'} PagerMaid 与 bot 后端正常运行"
                     if active == "active" else f"❌ PagerMaid：{active}")
    except Exception:
        pass
    return "\n".join(lines)

_orig_handle = handle
def handle(chat_id, cmd):  # noqa: F811
    cmd = TEXT_CMDS.get(cmd, cmd)
    if cmd in ("/start", "/help"):
        api("sendMessage", {"chat_id": chat_id,
                            "text": "🐱 私人通知中心\n主人的私人投递箱。\n\n"
                                    "/status 查状态\n/morning 看早报",
                            "reply_markup": REPLY_KB})
    elif cmd == "/morning":
        send_text(chat_id, morning_text(), MENU)
    else:
        _orig_handle(chat_id, cmd)

def queue_poller():
    queue = os.path.join(BASE, "notify_queue.jsonl")
    pos_file = os.path.join(BASE, "queue_pos.json")
    pos = 0
    try:
        pos = json.load(open(pos_file))["pos"]
    except Exception:
        pass
    while True:
        try:
            open(os.path.join(BASE, "heartbeat"), "w").write(str(time.time()))
            if os.path.exists(queue):
                size = os.path.getsize(queue)
                if size < pos:
                    pos = 0
                if size > pos:
                    with open(queue, encoding="utf-8") as f:
                        f.seek(pos)
                        lines = f.readlines()
                        pos = f.tell()
                    json.dump({"pos": pos}, open(pos_file, "w"))
                    for ln in lines:
                        if not ln.strip():
                            continue
                        item = json.loads(ln)
                        kb = None
                        if item.get("buttons") and item.get("uid"):
                            kb = [[{"text": "✅ 放行",
                                    "callback_data": f"allow:{item['uid']}"},
                                   {"text": "🚫 拉黑",
                                    "callback_data": f"deny:{item['uid']}"}]]
                        send_text(OWNER_ID, item["text"], kb)
        except Exception as exc:
            print("queue error:", repr(exc), flush=True)
        time.sleep(3)

def morning_scheduler():
    sent_for = None
    while True:
        now = datetime.datetime.now(CST)
        if now.hour == 9 and now.minute < 5 and sent_for != now.date():
            sent_for = now.date()
            try:
                send_text(OWNER_ID, morning_text(), MENU)
            except Exception as exc:
                print("morning error:", repr(exc), flush=True)
        time.sleep(30)

_orig_main = main
def main():  # noqa: F811
    threading.Thread(target=queue_poller, daemon=True).start()
    threading.Thread(target=morning_scheduler, daemon=True).start()
    _orig_main()

if __name__ == "__main__":
    main()
