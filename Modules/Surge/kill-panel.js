// 活跃连接打断面板: 点击面板打断命中正则的活跃连接
var args = {};
((typeof $argument !== "undefined" && $argument) || "").split("&").forEach(function (kv) {
  var i = kv.indexOf("="); if (i > 0) args[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1));
});
var pattern = args.kill_regex || ".*";
var re; try { re = new RegExp(pattern); } catch (e) { re = /.*/; }
function ago(ts) {
  if (!ts) return "无记录";
  var s = Math.floor(Date.now() / 1000 - ts);
  if (s < 60) return s + " 秒前";
  if (s < 3600) return Math.floor(s / 60) + " 分钟前";
  return Math.floor(s / 3600) + " 小时前";
}
$httpAPI("GET", "/v1/requests/active", null, function (r) {
  var reqs = (r && r.requests) || [];
  var hit = reqs.filter(function (q) { return re.test(q.URL || q.remoteHost || ""); });
  var last = null;
  try { last = JSON.parse($persistentStore.read("kill-panel-last") || "null"); } catch (e) {}
  var done = function () {
    $done({
      title: "活跃 " + reqs.length + " · 命中 " + hit.length,
      content: "点击打断 " + pattern + "\n上次 " + (last ? last.hit + "/" + last.total + " · " + ago(last.ts) : "无记录"),
      icon: "xmark.circle", "icon-color": "#D64545"
    });
  };
  if (!hit.length) { done(); return; }
  var pending = hit.length;
  hit.forEach(function (q) {
    $httpAPI("POST", "/v1/requests/kill", { id: q.id }, function () {
      if (--pending === 0) {
        $persistentStore.write(JSON.stringify({ hit: hit.length, total: reqs.length, ts: Math.floor(Date.now() / 1000) }), "kill-panel-last");
        done();
      }
    });
  });
});
