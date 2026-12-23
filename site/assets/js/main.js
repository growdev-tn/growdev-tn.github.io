/* GrowDev — boot */
(function () {
  "use strict";
  function boot() {
    var GD = window.GD;
    GD.theme.init(); // first: the toggle must work even if something below fails
    GD.ui.init();
    if (GD.media) GD.media.init(); // the product pages only
    if (GD.story) GD.story.init(); // the home page only
    if (GD.reel) GD.reel.init(); // a page with an animated overview (the Odoo page)
    if (GD.essai) GD.essai.init(); // the trial e-invoice page only
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
