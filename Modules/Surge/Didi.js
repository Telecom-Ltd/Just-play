/*
 * 滴滴出行首页精简
 * 作者：大橘为重
 * 移除首页「靠谱租车 / 省心包车 / 滴滴酒店 / 热门活动推荐」（横幅/营销卡片开关默认关）
 */
(function () {
  var ARG_KEYS = ["hide_rental", "hide_chartered", "hide_hotel", "hide_activity", "hide_ads"];
  function toBool(v, def) {
    if (v === undefined || v === null || v === "") return def;
    if (typeof v === "boolean") return v;
    var s = String(v).toLowerCase().trim();
    return s === "true" || s === "1" || s === "yes" || s === "on";
  }
  var CFG = {};
  ARG_KEYS.forEach(function (k) { CFG[k] = true; });
  try {
    var arg = typeof $argument !== "undefined" ? $argument : null;
    if (typeof arg === "string" && arg) {
      arg.split("&").forEach(function (pair) {
        var i = pair.indexOf("=");
        if (i > 0) CFG[pair.slice(0, i).trim()] = toBool(pair.slice(i + 1), true);
      });
    } else if (Array.isArray(arg)) {
      ARG_KEYS.forEach(function (k, i) { if (i < arg.length) CFG[k] = toBool(arg[i], true); });
    } else if (arg && typeof arg === "object") {
      ARG_KEYS.forEach(function (k) { if (k in arg) CFG[k] = toBool(arg[k], true); });
    }
  } catch (e) {}

  if (typeof $response === "undefined" || !$response || !$response.body) { $done({}); return; }
  var body = typeof $response.body === "string" ? $response.body : "";
  var j;
  try { j = JSON.parse(body); } catch (e) { $done({}); return; }

  var INSTANCE_SWITCH = {
    homedown_car_rental: "hide_rental",
    homedown_chartered_car: "hide_chartered",
    homedown_hotel: "hide_hotel",
    homedown_banner: "hide_activity"
  };
  var TITLE_SWITCH = [
    ["靠谱租车", "hide_rental"],
    ["省心包车", "hide_chartered"],
    ["滴滴酒店", "hide_hotel"],
    ["热门活动推荐", "hide_activity"]
  ];
  var AD_CARDS = ["super_banner_card", "new_loss_banner_card", "marketing_card", "exclusive_benefit_card"];

  function titleBlocked(title) {
    if (!title || typeof title !== "string") return false;
    for (var i = 0; i < TITLE_SWITCH.length; i++) {
      if (CFG[TITLE_SWITCH[i][1]] && title.indexOf(TITLE_SWITCH[i][0]) >= 0) return true;
    }
    return false;
  }

  var changed = false;
  function clean(node, depth) {
    if (!node || typeof node !== "object" || depth > 12) return;
    if (Array.isArray(node)) {
      for (var i = node.length - 1; i >= 0; i--) {
        var it = node[i];
        if (CFG.hide_ads && typeof it === "string" && AD_CARDS.indexOf(it) >= 0) {
          node.splice(i, 1); changed = true; continue;
        }
        if (it && typeof it === "object") {
          var td = it.tplData || {};
          if (titleBlocked(td.main_title)) { node.splice(i, 1); changed = true; continue; }
        }
        clean(it, depth + 1);
      }
      return;
    }
    for (var k in node) {
      var v = node[k];
      if (k === "instances" && v && typeof v === "object" && !Array.isArray(v)) {
        for (var ik in v) {
          var sw = INSTANCE_SWITCH[ik];
          var inst = v[ik] || {};
          var itd = inst.tplData || {};
          if ((sw && CFG[sw]) || titleBlocked(itd.main_title)) {
            delete v[ik]; changed = true;
          }
        }
      }
      if (CFG.hide_ads && AD_CARDS.indexOf(k) >= 0) { delete node[k]; changed = true; continue; }
      if (typeof v === "string" && v.charAt(0) === "[" && v.indexOf("_card") > 0) {
        try {
          var arr = JSON.parse(v);
          if (Array.isArray(arr)) {
            var before = arr.length;
            clean(arr, depth + 1);
            if (arr.length !== before) { node[k] = JSON.stringify(arr); changed = true; }
            continue;
          }
        } catch (e) {}
      }
      clean(v, depth + 1);
    }
  }
  clean(j, 0);
  $done(changed ? { body: JSON.stringify(j) } : {});
})();
