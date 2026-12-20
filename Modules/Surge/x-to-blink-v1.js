// X 链接跳转第三方客户端 (默认 Blink)
// 请求模式: x.com / twitter.com 页面导航 -> 302 到 blink://open/...
// 响应模式: t.co 跳转到 X 帖子/主页/文章时, 改写 Location 到 Blink 深链
// 深链格式与 Blink 1.0 (app.blink.Blink) 自带 Safari 扩展 route.js 一致:
//   blink://open/post/<id>[/photo|video/<1-4>]
//   blink://open/profile/<handle>
//   blink://open/article/<id>
// argument 可传深链前缀 (默认 blink://open), 以后换第三方客户端改这里即可。
(function () {
  var argPrefix = "";
  if (typeof $argument === "string") argPrefix = $argument;
  else if ($argument && typeof $argument === "object") {
    argPrefix = $argument.PREFIX || $argument.prefix || "";
  }
  var prefix = (typeof argPrefix === "string" && argPrefix.trim())
    ? argPrefix.trim().replace(/^"|"$/g, "").replace(/\/+$/, "")
    : "blink://open";

  var HOSTS = {
    "x.com": 1, "www.x.com": 1, "mobile.x.com": 1,
    "twitter.com": 1, "www.twitter.com": 1, "mobile.twitter.com": 1
  };
  var RESERVED = {};
  ("i home explore search notifications messages settings login logout signup " +
   "intent share compose account oauth tos privacy jobs download about help " +
   "support hashtag communities premium subscriptions").split(" ")
    .forEach(function (w) { RESERVED[w] = 1; });

  function validID(v) { return /^[1-9][0-9]{0,19}$/.test(v); }
  function validHandle(v) {
    return /^[A-Za-z0-9_]{1,15}$/.test(v) && !RESERVED[v.toLowerCase()];
  }

  // https://x.com/... -> blink://open/... ; 不支持的路径返回 null (放行原请求)
  function convert(raw) {
    if (typeof raw !== "string" || raw.length > 2048) return null;
    var m = raw.match(/^https:\/\/([^/?#]+)([^?#]*)/i);
    if (!m) return null;
    var host = m[1].toLowerCase();
    if (!HOSTS[host]) return null;
    var path = m[2] || "/";
    if (/%|\\|\/\//.test(path)) return null;
    var p = path.split("/").filter(Boolean);

    if (p.length === 1 && validHandle(p[0])) {
      return prefix + "/profile/" + p[0];
    }
    if (p.length === 3 && p[0] === "i" && p[1] === "article" && validID(p[2])) {
      return prefix + "/article/" + p[2];
    }
    var pos = -1;
    if (p.length >= 3 && (validHandle(p[0]) || p[0] === "i") && p[1] === "status") pos = 2;
    else if (p.length >= 4 && p[0] === "i" && p[1] === "web" && p[2] === "status") pos = 3;
    else return null;
    if (!validID(p[pos])) return null;
    var out = prefix + "/post/" + p[pos];
    if (p.length === pos + 3 &&
        (p[pos + 1] === "photo" || p[pos + 1] === "video") &&
        /^[1-4]$/.test(p[pos + 2])) {
      out += "/" + p[pos + 1] + "/" + p[pos + 2];
    } else if (p.length !== pos + 1) {
      return null;
    }
    return out;
  }

  function header(headers, name) {
    if (!headers) return "";
    for (var k in headers) {
      if (k.toLowerCase() === name) return headers[k] || "";
    }
    return "";
  }

  // t.co 响应模式: 只改写指向 X 帖子/主页/文章的 Location, 其余原样放行
  if (typeof $response !== "undefined" && $response) {
    var loc = header($response.headers, "location");
    var target = convert(loc);
    if (target) {
      var headers = {};
      for (var k in $response.headers) headers[k] = $response.headers[k];
      for (var k2 in headers) {
        if (k2.toLowerCase() === "location") delete headers[k2];
      }
      headers["Location"] = target;
      $done({ headers: headers });
    } else {
      $done({});
    }
    return;
  }

  // 请求模式: 只拦截页面导航 (GET + Accept: text/html),
  // API / XHR / 图片等请求一律放行, 不影响 Blink 与网页版正常加载。
  var req = $request || {};
  var method = (req.method || "GET").toUpperCase();
  var accept = header(req.headers, "accept");
  var url = req.url || "";
  if (method !== "GET" || accept.indexOf("text/html") === -1 ||
      /[?&]blink_redirect=0(&|$)/.test(url)) {
    $done({});
    return;
  }
  var deep = convert(url);
  if (deep) {
    $done({
      response: {
        status: 302,
        headers: { Location: deep, "Cache-Control": "no-store" },
        body: ""
      }
    });
  } else {
    $done({});
  }
})();
