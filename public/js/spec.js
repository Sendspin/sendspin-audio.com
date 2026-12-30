(function () {
  var ORIGIN = "https://www.sendspin-audio.com";

  // Switching versions links the slug of the heading in the address bar, which survives renumbering where the section number may not.
  function currentSection() {
    var heading = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (!heading) return "";
    var slug = heading.querySelector("a[id]:not([id^='section-'])");
    return "#" + (slug || heading).id;
  }

  var nav = document.querySelector(".guide__nav");
  var drawer = nav && nav.closest(".guide__drawer");
  var narrow = matchMedia("(max-width: 900px)");

  if (nav) {
    // The bar sits lower until it sticks under the header, so fit the open list to the space below it.
    function fitList() {
      nav.style.maxHeight = drawer.open && narrow.matches ? innerHeight - nav.getBoundingClientRect().top + "px" : "";
    }
    window.addEventListener("scroll", function () {
      if (drawer.open && narrow.matches) fitList();
    }, { passive: true });
    window.addEventListener("resize", fitList);
    narrow.addEventListener("change", fitList);
    drawer.addEventListener("toggle", function () {
      fitList();
      var activeLink = nav.querySelector("[aria-current='location']");
      if (drawer.open && narrow.matches && activeLink) {
        nav.scrollTop += activeLink.getBoundingClientRect().top - nav.getBoundingClientRect().top - nav.clientHeight / 3;
      }
    });
    document.addEventListener("focusin", function (e) {
      if (narrow.matches && drawer.open && !drawer.contains(e.target)) drawer.open = false;
    });
  }

  document.addEventListener("keydown", function (e) {
    var open = e.key === "Escape" && (document.querySelector(".spec__picker[open]") || (narrow.matches && drawer && drawer.open && drawer));
    if (!open) return;
    open.open = false;
    if (open.contains(document.activeElement)) open.querySelector("summary").focus();
  });

  document.addEventListener("click", function (e) {
    var inPage = e.target.closest("a[href^='#']");
    // On narrow screens the open contents cover the text, so following a link or tapping outside closes them.
    if (drawer && drawer.open && narrow.matches && (inPage || !drawer.contains(e.target))) drawer.open = false;
    document.querySelectorAll(".spec__picker[open]").forEach(function (picker) {
      if (!picker.contains(e.target)) picker.open = false;
    });
    var switchLink = e.target.closest(".spec__switch");
    if (switchLink) {
      switchLink.hash = currentSection();
      var picker = switchLink.closest(".spec__picker");
      if (picker) picker.open = false;
    }
    var link = e.target.closest(".heading-anchor");
    if (!link || !navigator.clipboard) return;
    navigator.clipboard.writeText(ORIGIN + location.pathname + link.getAttribute("href")).then(function () {
      link.classList.add("is-copied");
      setTimeout(function () {
        link.classList.remove("is-copied");
      }, 1500);
    }, function () {});
  });
})();
