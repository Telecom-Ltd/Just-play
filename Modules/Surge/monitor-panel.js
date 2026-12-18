// 内存流量 Tailscale 实时监控面板
var args = {};
((typeof $argument !== "undefined" && $argument) || "").split("&").forEach(function (kv) {
  var i = kv.indexOf("="); if (i > 0) args[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1));
});
function fmt(b) {
  var u = ["B", "KB", "MB", "GB", "TB"], i = 0;
  while (b >= 1024 && i < 4) { b /= 1024; i++; }
  return b.toFixed(2) + " " + u[i];
}
function bar(p) {
  var n = Math.round(p * 10), s = "";
  for (var i = 0; i < 10; i++) s += i < n ? "▮" : "▯";
  return s;
}
function uptime(s) {
  var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60);
  return h > 0 ? h + "小时 " + m + "分钟" : m + "分钟";
}
var out = {};
var pending = 2;
function finish() {
  if (--pending > 0) return;
  var m = out.metrics || {}, lines = [];
  lines.push("内存：  " + fmt(m.memory || 0) + "  " + bar(Math.min(1, (m.memory || 0) / (50 * 1048576))));
  lines.push("运行：  " + uptime(m.uptime || 0));
  lines.push("流量：  ↓ " + fmt(m.inB || 0) + " ↑ " + fmt(m.outB || 0));
  lines.push("");
  var ts = out.ts || { tcp: 0, udp: 0 };
  lines.push("Tailscale 状态 · ready");
  lines.push("连接：  TCP " + ts.tcp + " / UDP " + ts.udp);
  lines.push("活跃连接：  " + (m.active || 0));
  lines.push("");
  lines.push("Surge " + ($environment["surge-version"] || "") + " · Build " + ($environment["surge-build"] || ""));
  $done({ title: "内存流量 Tailscale实时监控", content: lines.join("\n"), icon: "antenna.radiowaves.left.and.right", "icon-color": "#3B82F6" });
}
$httpClient.get({ url: "http://127.0.0.1:6171/v1/metrics", timeout: 10, headers: { "X-Key": args.api_key || "" } }, function (err, resp, data) {
  var m = { inB: 0, outB: 0 };
  if (!err && data) {
    data.split("\n").forEach(function (l) {
      var v = parseFloat(l.split(" ").pop());
      if (l.indexOf("surge_memory_bytes ") === 0) m.memory = v;
      else if (l.indexOf("surge_uptime_seconds ") === 0) m.uptime = v;
      else if (l.indexOf("surge_active_requests ") === 0) m.active = v;
      else if (l.indexOf("surge_interface_in_bytes_total") === 0) m.inB += v;
      else if (l.indexOf("surge_interface_out_bytes_total") === 0) m.outB += v;
    });
  }
  out.metrics = m; finish();
});
$httpAPI("GET", "/v1/requests/active", null, function (r) {
  var tcp = 0, udp = 0;
  ((r && r.requests) || []).forEach(function (q) {
    if ((q.policyName || "").indexOf("Tailnet") >= 0 || (q.originalPolicyName || "").indexOf("Tailnet") >= 0) {
      if ((q.method || "").toUpperCase() === "UDP") udp++; else tcp++;
    }
  });
  out.ts = { tcp: tcp, udp: udp }; finish();
});
