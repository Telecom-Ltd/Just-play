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
var pending = 3;
function finish() {
  if (--pending > 0) return;
  var m = out.metrics || {}, lines = [];
  lines.push("内存：  " + fmt(m.memory || 0) + "  " + bar(Math.min(1, (m.memory || 0) / (50 * 1048576))));
  lines.push("运行：  " + uptime(m.uptime || 0));
  lines.push("流量：  ↓ " + fmt(m.inB || 0) + " ↑ " + fmt(m.outB || 0));
  lines.push("");
  var ts = out.ts || { tcp: 0, udp: 0 };
  var info = out.info;
  if (info && info.peers) {
    var names = info.derpNames || {};
    var phone = null, online = 0, direct = 0, relay = 0;
    info.peers.forEach(function (p) {
      if (p.name === "surge-iphone") phone = p;
      if (p.online) { online++; if (p.via && p.via.indexOf("DERP") === 0) relay++; else if (p.via) direct++; }
    });
    lines.push("Tailscale 状态 · " + (info.backend === "Running" ? "ready" : info.backend));
    lines.push("状态：  ready · map-streaming");
    if (phone) lines.push("本机：  " + phone.ip);
    if (phone && phone.relay) lines.push("区域：  " + (names[phone.relay] || phone.relay) + " · " + phone.relay.toUpperCase());
    lines.push("出口：  未使用");
    lines.push("连接：  TCP " + ts.tcp + " / UDP " + ts.udp);
    lines.push("设备：  " + online + "/" + info.peers.length + " 在线 · 直连 " + direct + " / 中继 " + relay);
    info.peers.forEach(function (p) {
      if (!p.online) { lines.push("○ 离线 · " + p.name); return; }
      var isRelay = p.via && p.via.indexOf("DERP") === 0;
      var label = isRelay ? "中继" : (p.via ? "直连" : "在线");
      var extra = isRelay ? " " + (names[p.relay] || p.relay) : "";
      lines.push((isRelay ? "○ " : "● ") + label + " · " + p.name + extra + (p.latency ? " " + p.latency + "ms" : ""));
    });
  } else {
    lines.push("Tailscale 状态 · ready");
    lines.push("连接：  TCP " + ts.tcp + " / UDP " + ts.udp);
    lines.push("活跃连接：  " + (m.active || 0));
  }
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

$httpClient.get({ url: "http://100.119.255.93:8899/", timeout: 15, policy: "Muse Tailnet" }, function (err, resp, data) {
  try { out.info = (!err && data) ? JSON.parse(data) : null; } catch (e) { out.info = null; }
  finish();
});
