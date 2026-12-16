const latestSpec = require("./latestSpec.js");

module.exports = {
  "footer": {
    "listen": [
      { "href": "/#whole-room", "label": "The experience" },
      { "href": "/#live-demo", "label": "Live demo" },
      { "href": "/#start", "label": "Get started" },
      { "href": "https://www.home-assistant.io/connect/aux-2/", "label": "Connect AUX-2" }
    ],
    "build": [
      { "href": "/build/", "label": "Build with Sendspin" },
      { "href": "/build/manufacturers/", "label": "For hardware makers" },
      { "href": "/build/guide/", "label": "Implementation guide" },
      { "href": "/build/sdks/", "label": "SDKs & libraries" },
      { "href": latestSpec.url, "label": "Spec" },
      { "href": "https://www.github.com/Sendspin", "label": "GitHub" }
    ],
    "community": [
      { "href": "https://discord.gg/kaVm8hGpne", "label": "Discord" },
      { "href": "https://www.openhomefoundation.org", "label": "Open Home Foundation" },
      { "href": "mailto:sendspin@openhomefoundation.org", "label": "Contact" }
    ]
  }
};
