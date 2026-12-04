(function () {
  var ORIGIN = "https://www.sendspin-audio.com";

  // Resolve a hash to its heading. Older links name the slug anchor inside the heading.
  function findHeading(hash) {
    var el = hash.length > 1 && document.getElementById(hash.slice(1));
    return el && el.closest("h1, h2, h3, h4, h5, h6");
  }

  function showHeading() {
    var heading = findHeading(location.hash);
    if (!heading || !heading.id || "#" + heading.id === location.hash) return;
    history.replaceState(null, "", "#" + heading.id);
    heading.scrollIntoView();
  }

  showHeading();
  window.addEventListener("hashchange", showHeading);

  document.addEventListener("click", function (e) {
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
