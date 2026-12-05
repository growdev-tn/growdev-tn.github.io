/* GrowDev — runtime strings. Pages are translated at build time (tools/build.mjs);
   this only serves the strings that scripts create on the fly (the sentence the theme toggle announces). */
(function () {
  "use strict";
  var GD = window.GD = window.GD || {};
  var root = document.documentElement, lang = root.getAttribute("lang") || "fr", dict = GD.dict || {};

  function t(key, vars) {
    var s = dict[key];
    if (s == null) return key;
    return vars ? s.replace(/\{(\w+)\}/g, function (_, k) { return vars[k] != null ? vars[k] : ""; }) : s;
  }

  GD.i18n = { lang: lang, rtl: root.getAttribute("dir") === "rtl", t: t };
})();
