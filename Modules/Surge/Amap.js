/*
 * 高德出行精简
 * 作者：Tom
 * 首页 / 探索 / 打车三页可隐藏参数 + 开屏广告关闭
 * 数据来源（2026-12-27 抓包确认，响应 gzip 解压后为明文 JSON）：
 *   打车：m5-zb.amap.com /ws/promotion-web/resource、/ws/boss/order_web/friendly_information、/ws/boss/car/order/content_info
 *   首页：m5.amap.com /ws/faas/amap-navigation/main-page-assets、main-page-aiqs；center.amap.com /ws/oss/maplayer/list/
 *   探索：ai.amap.com /v1/ai_rec/home_qs（SSE，MdCard_Explore 卡片）
 *   开屏：amap-aos-info-nogw.amap.com /ws/aos/alimama/splash_screen_rt；m5.amap.com /ws/shield/dsp/app/startup/init（flashpic）
 */
(function () {
  var DEFAULTS = {
    splash: true, ride_promo: true, ride_benefit: true, ride_skin: true,
    ride_tips: true, home_msg: true, home_bubble: false, home_layer: false,
    explore_card: true, ride_task: true, ride_union: true, ride_coupon_bubble: true,
    home_feed: true, home_ai_search: true,
    ride_package: true, ride_member_banner: true, ride_vip_card: true, ride_mileage: true,
    mine_car: true, mine_loan: true, mine_interact: true
  };
  function toBool(v, def) {
    if (v === undefined || v === null || v === "") return def;
    if (typeof v === "boolean") return v;
    var s = String(v).toLowerCase().trim();
    return s === "true" || s === "1" || s === "yes" || s === "on";
  }
  var CFG = {};
  Object.keys(DEFAULTS).forEach(function (k) { CFG[k] = DEFAULTS[k]; });
  try {
    var arg = typeof $argument !== "undefined" ? $argument : null;
    if (typeof arg === "string" && arg) {
      arg.split("&").forEach(function (pair) {
        var i = pair.indexOf("=");
        if (i > 0) {
          var k = pair.slice(0, i).trim();
          if (k in CFG) CFG[k] = toBool(pair.slice(i + 1), DEFAULTS[k]);
        }
      });
    } else if (arg && typeof arg === "object") {
      Object.keys(CFG).forEach(function (k) { if (k in arg) CFG[k] = toBool(arg[k], DEFAULTS[k]); });
    }
  } catch (e) {}

  if (typeof $response === "undefined" || !$response || typeof $response.body !== "string" || !$response.body) { $done({}); return; }
  var url = (typeof $request !== "undefined" && $request && $request.url) || "";
  var body = $response.body;

  // 探索页 SSE：按事件块过滤含 MdCard_Explore 的 data
  if (url.indexOf("/v1/ai_rec/home_qs") !== -1) {
    if (!CFG.explore_card) { $done({}); return; }
    var blocks = body.split(/\r?\n\r?\n/);
    var kept = blocks.filter(function (b) { return b.indexOf("MdCard_Explore") === -1; });
    if (kept.length === blocks.length) { $done({}); return; }
    $done({ body: kept.join("\n\n") });
    return;
  }

  // 开屏素材接口：响应为 multipart 包裹的 JSON，清空 custom_list
  if (url.indexOf("splash_screen_rt") !== -1) {
    if (!CFG.splash) { $done({}); return; }
    var nb = body.replace(/"custom_list"\s*:\s*\[[^\]]*\]/, '"custom_list":[]');
    $done(nb === body ? {} : { body: nb });
    return;
  }

  // 首页动态信息流：ai_rec/home_explore SSE 卡片流，滤掉全部 component 事件块
  if (url.indexOf("/v1/ai_rec/home_explore") !== -1) {
    if (!CFG.home_feed) { $done({}); return; }
    var fblocks = body.split(/\r?\n\r?\n/);
    var fkept = fblocks.filter(function (b) { return b.indexOf('"component"') === -1; });
    if (fkept.length === fblocks.length) { $done({}); return; }
    $done({ body: fkept.join("\n\n") });
    return;
  }

  var j;
  try { j = JSON.parse(body); } catch (e) { $done({}); return; }
  var changed = false;
  function clear(obj, key) {
    if (obj && Array.isArray(obj[key]) && obj[key].length) { obj[key] = []; changed = true; }
  }

  if (url.indexOf("/ws/promotion-web/resource") !== -1) {
    // 两种结构：/resource 为 data.banner 数组；/resource/home 为 data.banner.data.banner
    var pd = null;
    if (j.data && Array.isArray(j.data.banner)) pd = j.data;
    else if (j.data && j.data.banner && j.data.banner.data && Array.isArray(j.data.banner.data.banner)) pd = j.data.banner.data;
    if (pd) {
      var TYPE_CFG = { task: "ride_task", union: "ride_union", coupon: "ride_package",
        ad: "ride_member_banner", vip: "ride_vip_card", vip_exchange: "ride_mileage" };
      var removedTypes = {};
      if (CFG.ride_promo) {
        pd.banner.forEach(function (b) { if (b && b.banner_type) removedTypes[b.banner_type] = true; });
        clear(pd, "banner");
      } else {
        var before = pd.banner.length;
        pd.banner = pd.banner.filter(function (b) {
          var ck = b && TYPE_CFG[b.banner_type];
          if (ck && CFG[ck]) { removedTypes[b.banner_type] = true; return false; }
          return true;
        });
        if (pd.banner.length !== before) changed = true;
      }
      if (pd.config) {
        ["first", "second", "third"].forEach(function (k) {
          if (Array.isArray(pd.config[k])) {
            var bl = pd.config[k].length;
            pd.config[k] = CFG.ride_promo ? [] : pd.config[k].filter(function (t) { return !removedTypes[t]; });
            if (pd.config[k].length !== bl) changed = true;
          }
        });
      }
    }
  } else if (url.indexOf("/ws/boss/order/car/king_toolbox_car_bubble") !== -1) {
    if (CFG.ride_coupon_bubble && j.data) { j.data = {}; changed = true; }
  } else if (url.indexOf("/ws/boss/order_web/friendly_information") !== -1) {
    var h = j.data && j.data.homePage;
    if (h) {
      if (CFG.ride_benefit) { clear(h, "banners"); clear(h, "integratedBanners"); }
      if (CFG.ride_skin) {
        clear(h, "skins");
        if (h.skinAndTips) { h.skinAndTips.skin = null; clear(h.skinAndTips, "tips"); }
      }
      if (CFG.ride_tips) {
        clear(h, "integratedTips");
        ["carouselTips", "tips"].forEach(function (k) {
          if (h[k]) { clear(h[k], "content"); }
        });
      }
    }
  } else if (url.indexOf("/ws/boss/car/order/content_info") !== -1) {
    var ld = j.data && j.data.lubanData;
    if (CFG.ride_skin && ld && ld.skin) { clear(ld.skin, "dataList"); }
    if (CFG.ride_benefit && ld && ld.topArea) { ld.topArea = null; changed = true; }
  } else if (url.indexOf("/ws/faas/amap-navigation/main-page-assets") !== -1) {
    if (CFG.home_msg && j.data && j.data.pull3) clear(j.data.pull3, "msgs");
  } else if (url.indexOf("/ws/faas/amap-navigation/main-page-aiqs") !== -1) {
    if (CFG.home_bubble && j.data) { clear(j.data, "mapBizList"); clear(j.data, "cardList"); }
  } else if (url.indexOf("/ws/oss/maplayer/list") !== -1) {
    if (CFG.home_layer) clear(j, "layer_list");
  } else if (url.indexOf("/ws/c3frontend/af-ai-search/search") !== -1) {
    if (CFG.home_ai_search && j.data) {
      // 整卡去掉：template 一并清空，避免前端拿空 modules 渲染异常卡
      j.data = { template: "", regions: { content: [] }, modules: {} };
      changed = true;
    }
  } else if (url.indexOf("/ws/shield/dsp/profile/index/nodefaasv3") !== -1) {
    // 我的页：data.cardList 卡片列表。MineNewDoubleRowCard 的 itemList 含我的车/借钱；
    // PopularActivitiesCard（content.title=互动专区）整卡移除。足迹/语音包车标/入口卡保留。
    if (j.data && Array.isArray(j.data.cardList)) {
      var beforeCards = j.data.cardList.length;
      j.data.cardList = j.data.cardList.filter(function (card) {
        if (!card) return true;
        var cont = card.content || {};
        if (CFG.mine_interact && (card.dataKey === "PopularActivitiesCard" || cont.title === "互动专区")) return false;
        if (Array.isArray(cont.itemList)) {
          var bl = cont.itemList.length;
          cont.itemList = cont.itemList.filter(function (it) {
            if (!it) return true;
            if (CFG.mine_car && it.headTitle === "我的车") return false;
            if (CFG.mine_loan && it.headTitle === "借钱") return false;
            return true;
          });
          if (cont.itemList.length !== bl) changed = true;
          if (bl > 0 && cont.itemList.length === 0) return false;
        }
        return true;
      });
      if (j.data.cardList.length !== beforeCards) changed = true;
    }
  } else if (url.indexOf("/ws/shield/dsp/app/startup/init") !== -1) {
    var d = j.data && j.data.app_conf_init && j.data.app_conf_init.datas;
    if (CFG.splash && d) {
      clear(d, "flashpic");
      if (d.splash_screen_source !== undefined && d.splash_screen_source !== 0) {
        d.splash_screen_source = 0; changed = true;
      }
    }
  }

  $done(changed ? { body: JSON.stringify(j) } : {});
})();
