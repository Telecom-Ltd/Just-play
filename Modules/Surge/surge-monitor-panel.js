// Surge 状态面板：数据来自每分钟运行的监控服务汇总
// （流量/内存/出口/状态），本脚本只负责展示。
var REGION_CN = {
  "Japan": "日本", "Hong Kong": "香港", "Singapore": "新加坡",
  "Taiwan": "台湾", "United States": "美国", "Korea": "韩国",
  "United Kingdom": "英国"
};
function bar(p) {
  var n = Math.round(Math.min(1, p) * 10), s = "";
  for (var i = 0; i < 10; i++) s += i < n ? "▮" : "▯";
  return s;
}
function bytes(b) {
  if (b == null) return "-";
  if (b >= 1073741824) return (b / 1073741824).toFixed(2) + " GB";
  if (b >= 1048576) return (b / 1048576).toFixed(1) + " MB";
  if (b >= 1024) return (b / 1024).toFixed(1) + " KB";
  return b + " B";
}
function uptime(s) {
  if (!s && s !== 0) return "-";
  var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600),
      m = Math.floor(s % 3600 / 60);
  return d > 0 ? d + "天" + h + "小时" : h > 0 ? h + "小时" + m + "分钟" : m + "分钟";
}
function hhmm(ts) {
  var d = new Date(ts * 1000);
  function p(n) { return (n < 10 ? "0" : "") + n; }
  return p(d.getHours()) + ":" + p(d.getMinutes());
}
function region(name) { return REGION_CN[name] || name || "-"; }
$httpClient.get({ url: "https://probe.vrrc.ccwu.cc/api/surge-monitor", timeout: 15 },
function (err, resp, data) {
  var d = null;
  try { d = (!err && data) ? JSON.parse(data) : null; } catch (e) { d = null; }
  if (!d || !d.ok) {
    $done({ title: "Surge 状态", content: "监控数据暂时取不到\n稍后点一下刷新",
            style: "error", icon: "waveform.path.ecg", "icon-color": "#EF4444" });
    return;
  }
  var mem = d.memory_mb || 0;
  var pct = Math.round(mem / 50 * 100);
  var g = d.groups || {};
  function w(str) {
    var n = 0;
    for (var i = 0; i < str.length; i++) n += str.charCodeAt(i) > 255 ? 2 : 1;
    return n;
  }
  function row(left, right) {
    var pad = Math.max(1, Math.round((19 - w(left)) / 2)), sp = "";
    for (var i = 0; i < pad; i++) sp += "\u3000";
    return left + sp + right;
  }
  var stale = d.updated && (Date.now() / 1000 - d.updated > 180);
  var lines = [];
  lines.push(row("↓ " + bytes(d.download_bytes), "↑ " + bytes(d.upload_bytes)));
  lines.push(row("内存 " + pct + "%  " + mem + " MB", bar(mem / 50)));
  lines.push(row("出口 " + region(g.exit),
                 "活跃 " + (d.active_requests != null ? d.active_requests : "-")));
  lines.push(row("Muse " + region(g.Muse), "ChatGPT " + region(g.chatgpt)));
  lines.push(row("Telegram " + region(g.telegram), "X " + region(g.x)));
  lines.push(row("运行 " + uptime(d.uptime_sec),
                 "更新 " + (d.updated ? hhmm(d.updated) : "-") + (stale ? "（延迟）" : "")));
  if (d.mode !== "rule") lines.push("⚠ 当前不是规则模式：" + d.mode);
  if (d.switched && d.switched.length) {
    lines.push("已自动切换：" + d.switched.join("、") + " → Fallback");
  }
  var style = (mem >= 45 || d.mode !== "rule") ? "error"
            : (mem >= 35 || stale) ? "info" : "good";
  var color = style === "error" ? "#EF4444" : style === "info" ? "#F59E0B" : "#22C55E";
  $done({ title: "Surge 状态", content: lines.join("\n"), style: style,
          icon: "waveform.path.ecg", "icon-color": color });
});
