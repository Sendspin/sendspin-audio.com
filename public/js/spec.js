(function () {
  var ORIGIN = "https://www.sendspin-audio.com";

  // Resolve a hash to its heading. Older links name the slug anchor inside the heading.
  function findHeading(hash) {
    var el = hash.length > 1 && document.getElementById(hash.slice(1));
    return el && el.closest("h1, h2, h3, h4, h5, h6");
  }

  var headings = document.querySelectorAll(".guide__article :is(h2, h3, h4, h5, h6)[id]");
  var target = null;

  function showHeading() {
    var heading = findHeading(location.hash);
    target = heading;
    if (!heading || !heading.id || "#" + heading.id === location.hash) return;
    history.replaceState(null, "", "#" + heading.id);
    heading.scrollIntoView();
  }

  showHeading();
  window.addEventListener("hashchange", showHeading);

  // A heading the reader navigated to wins while it is above the reading line, or on screen at the end of the page.
  function currentHeading() {
    if (!scrollY) return null;
    // The reading line sits a third down the window, but never above where a heading lands after a jump.
    var line = Math.max(innerHeight / 3, headings.length ? parseFloat(getComputedStyle(headings[0]).scrollMarginTop) + 1 : 0);
    if (target) {
      var top = target.getBoundingClientRect().top;
      var atBottom = innerHeight + scrollY >= document.documentElement.scrollHeight - 1;
      if (top >= 0 && (top < line || (atBottom && top < innerHeight))) return target;
      if (top < 0) target = null;
    }
    var current = null;
    for (var i = 0; i < headings.length && headings[i].getBoundingClientRect().top < line; i++) {
      current = headings[i];
    }
    return current;
  }

  // Switching versions links the slug, which survives renumbering where the section number may not.
  function currentSection() {
    var heading = currentHeading();
    if (!heading) return "";
    var slug = heading.querySelector("a[id]:not([id^='section-'])");
    return "#" + (slug || heading).id;
  }

  var nav = document.querySelector(".guide__nav");
  var drawer = nav && nav.closest(".guide__drawer");
  var picker = nav && nav.querySelector(".spec__picker");
  var current = drawer && drawer.querySelector(".spec__current");
  var narrow = matchMedia("(max-width: 900px)");
  var navLinks = {};
  var activeLink = null;
  var activeHeading = null;
  var addressTimer;

  function updateNav() {
    var heading = currentHeading();
    var link = null;
    for (var i = 0; heading && i < headings.length; i++) {
      link = navLinks[headings[i].id] || link;
      if (headings[i] === heading) break;
    }
    if (heading !== activeHeading) {
      activeHeading = heading;
      // Browsers limit how often a page may call replaceState, so wait until the current heading stops changing.
      clearTimeout(addressTimer);
      addressTimer = setTimeout(function () {
        history.replaceState(null, "", activeHeading ? "#" + activeHeading.id : location.pathname + location.search);
      }, 150);
    }
    if (link === activeLink) return;
    if (activeLink) {
      activeLink.removeAttribute("aria-current");
      nav.querySelectorAll(".is-active, .is-open").forEach(function (el) {
        el.classList.remove("is-active", "is-open");
      });
    }
    activeLink = link;
    if (current) current.textContent = link ? link.textContent : "";
    if (!link) return;
    var section = link.closest(".guide__nav-list > li");
    section.classList.add("is-open");
    section.querySelector(".guide__nav-link").classList.add("is-active");
    link.classList.add("is-active");
    link.setAttribute("aria-current", "location");
    var list = narrow.matches ? nav : drawer;
    var box = list.getBoundingClientRect();
    var top = picker && !narrow.matches ? Math.max(box.top, picker.getBoundingClientRect().bottom) : box.top;
    var rect = link.getBoundingClientRect();
    if (rect.top < top) list.scrollTop -= top - rect.top;
    else if (rect.bottom > box.bottom) list.scrollTop += rect.bottom - box.bottom;
  }

  if (nav) {
    nav.querySelectorAll("a[href^='#']").forEach(function (a) {
      navLinks[a.getAttribute("href").slice(1)] = a;
    });
    nav.classList.add("is-tracking");
    var queued = false;
    window.addEventListener("scroll", function () {
      if (queued) return;
      queued = true;
      requestAnimationFrame(function () {
        queued = false;
        updateNav();
        if (drawer.open && narrow.matches) fitList();
      });
    }, { passive: true });
    window.addEventListener("hashchange", updateNav);
    // The bar sits lower until it sticks under the header, so fit the open list to the space below it.
    function fitList() {
      nav.style.maxHeight = drawer.open && narrow.matches ? innerHeight - nav.getBoundingClientRect().top + "px" : "";
    }
    window.addEventListener("resize", fitList);
    narrow.addEventListener("change", fitList);
    drawer.addEventListener("toggle", function () {
      fitList();
      if (drawer.open && narrow.matches && activeLink) {
        nav.scrollTop += activeLink.getBoundingClientRect().top - nav.getBoundingClientRect().top - nav.clientHeight / 3;
      }
    });
    document.addEventListener("focusin", function (e) {
      if (narrow.matches && drawer.open && !drawer.contains(e.target)) drawer.open = false;
    });
    updateNav();
  }

  document.addEventListener("keydown", function (e) {
    var open = e.key === "Escape" && (document.querySelector(".spec__picker[open]") || (narrow.matches && drawer && drawer.open && drawer));
    if (!open) return;
    open.open = false;
    if (open.contains(document.activeElement)) open.querySelector("summary").focus();
  });

  document.addEventListener("click", function (e) {
    var inPage = e.target.closest("a[href^='#']");
    if (inPage) target = findHeading(inPage.getAttribute("href"));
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
