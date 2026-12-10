(function () {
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
      // Leave the guide's current chapter link marked.
      nav.querySelectorAll("a[href^='#'].is-active, .is-open").forEach(function (el) {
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
      });
    }, { passive: true });
    window.addEventListener("hashchange", updateNav);
    updateNav();
  }

  document.addEventListener("click", function (e) {
    var inPage = e.target.closest("a[href^='#']");
    if (inPage) target = findHeading(inPage.getAttribute("href"));
  });
})();
