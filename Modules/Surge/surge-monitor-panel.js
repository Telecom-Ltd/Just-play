// Surge 节点质量监控面板：数据来自每分钟运行的监控服务汇总
// （地区延迟/内存/状态/日志/资源），本脚本只负责展示。
var FLAGS = {
  "Japan": "🇯🇵 日本", "Hong Kong": "🇭🇰 香港", "Singapore": "🇸🇬 新加坡",
  "Taiwan": "🇹🇼 台湾", "United States": "🇺🇸 美国", "Korea": "🇰🇷 韩国",
  "United Kingdom": "🇬🇧 英国"
};
function bar(p) {
  var n = Math.round(Math.min(1, p) * 10), s = "";
  for (var i = 0; i < 10; i++) s += i < n ? "▮" : "▯";
  return s;
}
function uptime(s) {
  if (!s && s !== 0) return "-";
  var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600),
      m = Math.floor(s % 3600 / 60);
  return d > 0 ? d + "天" + h + "小时" : h > 0 ? h + "小时" + m + "分钟" : m + "分钟";
}
function hhmmss(ts) {
  var d = new Date(ts * 1000);
  function p(n) { return (n < 10 ? "0" : "") + n; }
  return p(d.getHours()) + ":" + p(d.getMinutes()) + ":" + p(d.getSeconds());
}
$httpClient.get({ url: "https://probe.vrrc.ccwu.cc/api/surge-monitor", timeout: 15 },
function (err, resp, data) {
  var d = null;
  try { d = (!err && data) ? JSON.parse(data) : null; } catch (e) { d = null; }
  if (!d || !d.ok) {
    $done({ title: "节点质量监控", content: "监控数据暂时取不到\n稍后点一下刷新",
            style: "error", icon: "waveform.path.ecg", "icon-color": "#EF4444" });
    return;
  }
  var lines = [], bad = 0;
  var mem = d.memory_mb || 0;
  lines.push("内存 " + mem + " / 50 MB " + bar(mem / 50) +
             (d.memory_peak_mb ? " 峰值 " + d.memory_peak_mb : ""));
  lines.push((d.profile || "-") + " · " + (d.mode === "rule" ? "规则模式" : d.mode) +
             " · 运行 " + uptime(d.uptime_sec) +
             " · 活跃 " + (d.active_requests != null ? d.active_requests : "-"));
  var cells = (d.regions || []).map(function (r) {
    if (!r.ok) bad++;
    return (FLAGS[r.name] || r.name) + " " + (r.ok ? (r.ms != null ? r.ms + "ms" : "正常") : "✗ 异常");
  });
  for (var i = 0; i < cells.length; i += 2) {
    lines.push(cells[i] + (cells[i + 1] ? "   " + cells[i + 1] : ""));
  }
  if (d.switched && d.switched.length) {
    lines.push("已自动切换：" + d.switched.join("、") + " → Fallback");
  }
  lines.push("日志警告 " + (d.log_warn_err != null ? d.log_warn_err : "-") +
             " · 资源 " + (d.external_ready != null ? d.external_ready + "/" + d.external_total : "-") +
             " · 模块 " + (d.modules_enabled != null ? d.modules_enabled : "-"));
  var stale = d.updated && (Date.now() / 1000 - d.updated > 180);
  lines.push("更新 " + (d.updated ? hhmmss(d.updated) : "-") + (stale ? "（数据延迟）" : ""));
  var style = (bad > 0 || mem >= 45 || d.mode !== "rule") ? "error"
            : (mem >= 35 || stale) ? "info" : "good";
  var color = style === "error" ? "#EF4444" : style === "info" ? "#F59E0B" : "#22C55E";
  $done({ title: "节点质量监控", content: lines.join("\n"), style: style,
          icon: "waveform.path.ecg", "icon-color": color });
});
