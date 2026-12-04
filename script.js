// Theme toggle (persisted locally per browser)
(function () {
  var root = document.documentElement;
  var toggle = document.getElementById("theme-toggle");
  var stored = null;
  try {
    stored = localStorage.getItem("kayal-theme");
  } catch (e) {}
  var prefersDark =
    window.matchMedia &&
    window.matchMedia("(prefers-color-scheme: dark)").matches;
  var initial = stored || (prefersDark ? "dark" : "light");
  root.setAttribute("data-theme", initial);
  if (toggle) {
    toggle.setAttribute(
      "aria-label",
      initial === "dark" ? "Switch to light theme" : "Switch to dark theme"
    );
    toggle.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      toggle.setAttribute(
        "aria-label",
        next === "dark" ? "Switch to light theme" : "Switch to dark theme"
      );
      try {
        localStorage.setItem("kayal-theme", next);
      } catch (e) {}
    });
  }
})();

// Tabs: City & Airport <-> Tour Package
document.querySelectorAll(".tab").forEach(function (tab) {
  tab.addEventListener("click", function () {
    document.querySelectorAll(".tab").forEach(function (t) {
      t.classList.remove("active");
      t.setAttribute("aria-selected", "false");
    });
    document.querySelectorAll(".panel").forEach(function (p) {
      p.classList.remove("active");
    });
    tab.classList.add("active");
    tab.setAttribute("aria-selected", "true");
    document.getElementById("panel-" + tab.dataset.tab).classList.add("active");
  });
});

// --- WhatsApp booking alerts via WhatsApp's own click-to-chat link ---
// No bot, no API key, no backend — just fill in your business WhatsApp number below.
const WHATSAPP_BUSINESS_NUMBER = "918129763926"; // <-- your number, country code first, digits only (no + or spaces)

function sendBookingToWhatsApp(payload) {
  var text =
    payload.kind === "transfer"
      ? "New transfer booking request:\nPickup: " +
        payload.pickup +
        "\nDrop: " +
        payload.drop +
        "\nDate: " +
        (payload.date || "not specified") +
        "\nCar: " +
        payload.car +
        (payload.est ? "\nEstimated fare: " + payload.est : "")
      : "New package request:\nPackages (in order):\n- " +
        payload.packages.join("\n- ") +
        "\nStart date: " +
        (payload.date || "not specified") +
        "\nTravellers: " +
        payload.pax +
        "\nCar: " +
        payload.car;

  var url =
    "https://wa.me/" +
    WHATSAPP_BUSINESS_NUMBER +
    "?text=" +
    encodeURIComponent(text);
  window.open(url, "_blank");
}

// Booking form submission
document.querySelectorAll(".submit").forEach(function (btn) {
  btn.addEventListener("click", function () {
    var kind = btn.dataset.form;
    var box = document.getElementById("confirm-" + kind);
    var payload = { kind: kind };

    if (kind === "transfer") {
      payload.pickup =
        document.getElementById("t-pickup").value || "your pickup point";
      payload.drop =
        document.getElementById("t-drop").value || "your destination";
      payload.date = document.getElementById("t-date").value;
      payload.car = document.getElementById("t-car").value;
      payload.est = window.kayalEstimate || "";
    } else {
      payload.packages = selectedPlans.map(planLabel);
      if (!payload.packages.length) {
        box.textContent =
          "Choose at least one plan above — tap a plan chip, or add plans from the cards.";
        box.classList.add("show");
        return;
      }
      payload.date = document.getElementById("p-date").value;
      payload.pax = document.getElementById("p-pax").value || "2";
      payload.car = document.getElementById("p-car").value;
    }

    var successText =
      kind === "transfer"
        ? "Opening WhatsApp to confirm your transfer from " +
          payload.pickup +
          " to " +
          payload.drop +
          " — just hit send."
        : "Opening WhatsApp to confirm your " +
          payload.packages.join(" + ") +
          " request (" +
          payload.pax +
          " travellers) — just hit send.";

    box.textContent = successText;
    box.classList.add("show");

    sendBookingToWhatsApp(payload);
  });
});

// One quiet reveal pass for sections as they enter view
var prefersReducedMotion =
  window.matchMedia &&
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

var revealTargets = document.querySelectorAll(
  "#packages .pkg, .story-grid, .quote blockquote, .fleet-item, .head, .booker, .stats > div, .foot-grid > div"
);
revealTargets.forEach(function (el, i) {
  el.classList.add("reveal");
  // Small stagger so cards in the same row rise one after another
  // instead of all at once — skipped entirely for reduced-motion users.
  if (!prefersReducedMotion) {
    var delay = (i % 6) * 70;
    el.style.transitionDelay = delay + "ms";
  }
});

if ("IntersectionObserver" in window) {
  var io = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          var el = entry.target;
          el.classList.add("in");
          io.unobserve(el);
          // Once the entrance animation finishes, drop the reveal class
          // entirely so its slow transition stops overriding each card's
          // own fast hover-tilt transition (they'd otherwise fight forever).
          var settle = function (evt) {
            if (evt.target === el && evt.propertyName === "opacity") {
              el.classList.remove("reveal", "in");
              el.style.transitionDelay = "";
              el.removeEventListener("transitionend", settle);
            }
          };
          if (prefersReducedMotion) {
            el.classList.remove("reveal", "in");
          } else {
            el.addEventListener("transitionend", settle);
          }
        }
      });
    },
    { threshold: 0.15 }
  );
  revealTargets.forEach(function (el) {
    io.observe(el);
  });
} else {
  revealTargets.forEach(function (el) {
    el.classList.add("in");
  });
}

// --- 3D cursor-tilt on cards (packages, fleet, story art) ---
// Skipped for touch devices (no real hover) and reduced-motion users.
var supportsHover =
  window.matchMedia && window.matchMedia("(hover: hover)").matches;

if (supportsHover && !prefersReducedMotion) {
  var tiltElements = document.querySelectorAll(".fleet-item");

  tiltElements.forEach(function (el) {
    var maxTilt = 8; // degrees
    var raf = null;
    var rect = null;

    el.addEventListener("mouseenter", function () {
      // Measure once, before any tilt transform is applied — measuring a
      // self-transformed element mid-hover distorts the rect and causes
      // jittery, feedback-loop tilt calculations.
      rect = el.getBoundingClientRect();
    });

    el.addEventListener("mousemove", function (e) {
      if (!rect || raf) return; // throttle to one update per animation frame
      raf = requestAnimationFrame(function () {
        var x = e.clientX - rect.left;
        var y = e.clientY - rect.top;
        var cx = rect.width / 2;
        var cy = rect.height / 2;
        var rotateY = ((x - cx) / cx) * maxTilt;
        var rotateX = -((y - cy) / cy) * maxTilt;
        el.style.transform =
          "perspective(1000px) rotateX(" +
          rotateX.toFixed(2) +
          "deg) rotateY(" +
          rotateY.toFixed(2) +
          "deg) translateY(-4px) scale3d(1.02,1.02,1.02)";
        raf = null;
      });
    });

    el.addEventListener("mouseleave", function () {
      if (raf) {
        cancelAnimationFrame(raf);
        raf = null;
      }
      rect = null;
      el.style.transform = "";
    });
  });
}

// --- Hero entrance on load ---
(function () {
  var heroCopy = document.querySelector(".hero-copy");
  if (!heroCopy) return;
  // Small delay so the page has rendered before the fade-up starts —
  // feels intentional rather than instant.
  window.setTimeout(function () {
    heroCopy.classList.add("loaded");
  }, 120);
})();

// --- Subtle hero parallax on scroll (multi-layer depth) ---
(function () {
  if (prefersReducedMotion) return;
  var scene = document.querySelector(".hero-scene");
  var copy = document.querySelector(".hero-copy");
  var hint = document.querySelector(".scroll-hint");
  var hero = document.querySelector(".hero");
  var sun = document.getElementById("layer-sun");
  var water = document.getElementById("layer-water");
  var palms = document.getElementById("layer-palms");
  var boat = document.getElementById("layer-boat");
  if (!scene || !hero) return;

  var ticking = false;

  function updateParallax() {
    var rect = hero.getBoundingClientRect();
    // Only animate while the hero is at least partly on screen.
    if (rect.bottom > 0 && rect.top < window.innerHeight) {
      var progress = Math.min(Math.max(-rect.top / rect.height, 0), 1);
      var scale = 1 + progress * 0.06;
      scene.style.transform = "scale(" + scale.toFixed(3) + ")";

      // Each layer drifts at its own speed — background elements move
      // least, foreground elements move most — so the scene reads as
      // having real depth rather than sliding as one flat image.
      if (sun) sun.style.transform = "translateY(" + progress * 16 + "px)";
      if (water) water.style.transform = "translateY(" + progress * 34 + "px)";
      if (palms) palms.style.transform = "translateY(" + progress * 60 + "px)";
      if (boat)
        boat.style.transform =
          "translate(430px, " + (388 + progress * 82) + "px)";

      if (copy) {
        copy.style.transform = "translateY(" + progress * 30 + "px)";
        copy.style.opacity = String(1 - progress * 0.6);
      }
      if (hint) {
        hint.style.opacity = String(Math.max(0, 0.75 - progress * 3));
      }
    }
    ticking = false;
  }

  window.addEventListener(
    "scroll",
    function () {
      if (!ticking) {
        window.requestAnimationFrame(updateParallax);
        ticking = true;
      }
    },
    { passive: true }
  );

  updateParallax();
})();

// --- Header compacts and firms up once you've scrolled past the hero ---
(function () {
  var header = document.getElementById("site-header");
  if (!header) return;
  var ticking = false;

  function updateHeader() {
    header.classList.toggle("scrolled", window.scrollY > 40);
    ticking = false;
  }

  window.addEventListener(
    "scroll",
    function () {
      if (!ticking) {
        window.requestAnimationFrame(updateHeader);
        ticking = true;
      }
    },
    { passive: true }
  );

  updateHeader();
})();

// ============================================================
// Destination showcase + multi-plan selection
// ============================================================
var DEST = {
  munnar: {
    name: "Munnar Hills", label: "Munnar Hills — 2N/3D", tag: "2 nights · 3 days", price: "₹14,500",
    tagline: "Mist, tea terraces and ghat roads at their quietest hour.",
    facts: [["From Kochi", "≈130 km · 4 hrs"], ["Elevation", "≈1,500 m"], ["Best time", "Sep – Mar"], ["Pace", "Easy, scenic"]],
    highlights: ["Hairpin ghat roads with a driver who knows every viewpoint pull-off", "Rolling tea estates you can walk into for photographs", "Cool, clear mornings above the cloud line at Top Station", "A working spice estate stop on the way up"],
    places: [
      ["Top Station", "Viewpoint", "Munnar’s highest road-accessible point, with sunrise views over the Tamil Nadu plains."],
      ["Eravikulam National Park", "Wildlife", "Grasslands that are home to the endangered Nilgiri tahr."],
      ["Mattupetty Dam", "Lake", "A calm reservoir ringed by shola forest and grazing land."],
      ["Echo Point", "Scenery", "A hillside lake viewpoint where shouts bounce back off the valley."],
      ["Tea Museum", "Heritage", "The story of Munnar’s tea estates, from plantation to the cup."],
      ["Attukal & Lakkam Falls", "Waterfalls", "Cascades along the road that are fullest after the monsoon."]
    ],
    days: ["Kochi pickup, Cheeyappara and Valara waterfalls, spice-estate stop, check in at Munnar.", "Sunrise at Top Station, Eravikulam, Mattupetty Dam, Echo Point and tea gardens.", "Tea Museum, Attukal Falls, relaxed drive back to Kochi or the airport."]
  },
  alleppey: {
    name: "Alleppey Backwaters", label: "Alleppey Backwaters — 1N/2D", tag: "1 night · 2 days", price: "₹6,800",
    tagline: "Palm-fringed canals, slow water and a houseboat waiting on time.",
    facts: [["From Kochi", "≈55 km · 1.5 hrs"], ["Water", "Vembanad Lake"], ["Best time", "Nov – Feb"], ["Pace", "Slow, relaxed"]],
    highlights: ["Timed transfers matched to your houseboat check-in and check-out", "Canal-side villages where paddy fields lie below sea level", "Fresh karimeen and toddy-shop-style Kerala lunches", "Time to add a beach or bird sanctuary stop if you like"],
    places: [
      ["Vembanad Lake", "Backwaters", "Kerala’s longest lake and the main stage for houseboat cruising."],
      ["Kumarakom Bird Sanctuary", "Wildlife", "Mangrove and wetland birdlife, best in the early morning."],
      ["Alappuzha Beach", "Beach", "A broad sandy beach with an old pier, lovely at sunset."],
      ["Marari Beach", "Beach", "A quiet fishing-village beach north of the town."],
      ["Pathiramanal Island", "Island", "A small forested island on Vembanad, reached by boat."],
      ["Kuttanad", "Paddy country", "Farmland cultivated below sea level, unique to this region."]
    ],
    days: ["Pickup from Kochi or the airport, drive to Alleppey, houseboat check-in and a lakeside afternoon.", "Morning on the water, check-out, optional Alappuzha Beach stop, drop-off in Kochi."]
  },
  kovalam: {
    name: "Kovalam Coast", label: "Kovalam Coast — 3N/4D", tag: "3 nights · 4 days", price: "₹21,200",
    tagline: "Lighthouse views, quiet estuaries and a coast road made for unhurried driving.",
    facts: [["From Trivandrum airport", "≈15 km"], ["Coastline", "Arabian Sea"], ["Best time", "Oct – Mar"], ["Pace", "Beachside, easy"]],
    highlights: ["Crescent beaches with calm swimming zones and lifeguards", "Poovar’s estuary where river, sea and backwater meet", "An Ayurveda stop on the coast road for a massage or consultation", "Day trips to Trivandrum’s temples and museums"],
    places: [
      ["Lighthouse Beach", "Beach", "Kovalam’s signature beach, with a red-and-white lighthouse above it."],
      ["Hawa Beach", "Beach", "A wide, lively stretch with cafés and an evening crowd."],
      ["Poovar Island", "Backwaters", "A tranquil estuary with a golden-sand beach and boat rides."],
      ["Padmanabhaswamy Temple", "Heritage", "Trivandrum’s famous temple; dress code applies for entry."],
      ["Napier Museum", "Museum", "Indo-Saracenic architecture and art collections in the city."],
      ["Varkala Cliff", "Scenery", "Dramatic laterite cliffs above the sea, an optional day trip."]
    ],
    days: ["Airport pickup, check in at Kovalam, evening at Lighthouse Beach.", "Poovar estuary boat ride and a quiet beach afternoon.", "Trivandrum city: temple, Napier Museum and shopping.", "Ayurveda stop on the coast road, then airport or onward drop."]
  },
  thekkady: {
    name: "Thekkady Wildlife", label: "Thekkady Wildlife — 2N/3D", tag: "2 nights · 3 days", price: "₹16,000",
    tagline: "Spice-scented roads and a lake where elephants come down to drink.",
    facts: [["From Kochi", "≈165 km · 4.5 hrs"], ["Reserve", "Periyar Tiger Reserve"], ["Best time", "Oct – Mar"], ["Pace", "Active, outdoors"]],
    highlights: ["Boat safari on Periyar Lake, with elephants and birds along the shore", "Spice-garden walks where you see pepper, cardamom and clove growing", "Cardamom-hill viewpoints on the drive in", "Evening cultural shows in Kumily town"],
    places: [
      ["Periyar Lake Boat Safari", "Wildlife", "Cruise the reservoir for elephants, deer, wild boar and birds."],
      ["Spice Plantations", "Plantation", "Guided walks through pepper, cardamom, vanilla and coffee."],
      ["Kumily Spice Market", "Market", "Fresh-ground spices, tea and Ayurveda oils to take home."],
      ["Ramakkalmedu", "Viewpoint", "A windswept hilltop with views across to Tamil Nadu."],
      ["Vandanmedu", "Cardamom hills", "Rolling cardamom and tea country, quiet and green."],
      ["Kalaripayattu & Kathakali", "Culture", "Evening performances of Kerala’s martial art and classical dance."]
    ],
    days: ["Drive from Kochi through spice country, check in at Thekkady.", "Early boat safari on Periyar Lake, spice plantation walk, Kumily market, evening show.", "Ramakkalmedu or Vandanmedu viewpoint, return drive."]
  },
  kochi: {
    name: "Kochi Heritage", label: "Kochi Heritage — Full day", tag: "Full day", price: "₹4,200",
    tagline: "Portuguese, Dutch, Jewish and Chinese layers on one waterfront.",
    facts: [["Starting point", "Anywhere in Kochi"], ["Duration", "8 – 9 hrs"], ["Best time", "Oct – Mar"], ["Pace", "Walking + driving"]],
    highlights: ["Door-to-door pickup, with the car waiting at each stop", "Old-town streets that are best explored on foot", "Antique shops and spice warehouses in Jew Town", "Sunset at the harbour, with seafood nearby"],
    places: [
      ["Chinese Fishing Nets", "Landmark", "Cantilevered nets on the Fort Kochi shoreline, a symbol of the city."],
      ["Mattancherry Palace", "Heritage", "The “Dutch Palace” with Kerala murals depicting the Ramayana."],
      ["Jew Town & Paradesi Synagogue", "Heritage", "Antique lanes and one of the oldest synagogues in the Commonwealth."],
      ["St. Francis Church", "Heritage", "One of the oldest European-built churches in India."],
      ["Santa Cruz Basilica", "Heritage", "A Gothic-style basilica with a richly painted interior."],
      ["Kathakali Performance", "Culture", "A make-up demonstration and live dance-drama in the evening."]
    ],
    days: ["Morning: Mattancherry Palace, Jew Town and synagogue.", "Afternoon: St. Francis Church, Santa Cruz Basilica, Fort Kochi lanes.", "Evening: Chinese fishing nets at sunset and harbour promenade."]
  }
};

DEST.ooty = {
  name: "Ooty & Coonoor", label: "Ooty & Coonoor — 2N/3D", tag: "2 nights · 3 days", price: "₹19,500",
  tagline: "The Queen of Hill Stations, with tea slopes and a toy train.",
  facts: [["From Kochi", "≈290 km · 7 hrs"], ["Elevation", "≈2,200 m"], ["Best time", "Oct – Jun"], ["State", "Tamil Nadu"]],
  highlights: ["Cool, misty air even in the Kerala summer", "A ride on the Nilgiri Mountain Railway, a UNESCO World Heritage line", "Tea estates and factory visits on the way", "Gardens, lakes and viewpoints, all close together"],
  places: [
    ["Government Botanical Garden", "Gardens", "Terraced lawns and rare trees laid out in the 1840s."],
    ["Doddabetta Peak", "Viewpoint", "The highest point in the Nilgiris, with views over the hills."],
    ["Ooty Lake", "Lake", "A boating lake ringed by eucalyptus trees."],
    ["Nilgiri Mountain Railway", "Heritage", "A slow steam-era toy train through tunnels and tea country."],
    ["Coonoor — Sim’s Park & Dolphin’s Nose", "Scenery", "A quieter hill town with a woodland park and a dramatic rock viewpoint."],
    ["Pykara Lake & Falls", "Waterfall", "A calm reservoir and cascades on the Pykara river."]
  ],
  days: ["Drive from Kerala to Ooty, with tea-estate and viewpoint stops on the way up.", "Botanical Garden, Ooty Lake, Doddabetta Peak and the toy train to Coonoor.", "Sim’s Park and Dolphin’s Nose in Coonoor, then the return drive."]
};
DEST.kodaikanal = {
  name: "Kodaikanal", label: "Kodaikanal — 2N/3D", tag: "2 nights · 3 days", price: "₹17,500",
  tagline: "Pine forests, cliff walks and a lake shaped like a star.",
  facts: [["From Madurai", "≈120 km · 3 hrs"], ["Elevation", "≈2,100 m"], ["Best time", "Sep – Jun"], ["State", "Tamil Nadu"]],
  highlights: ["Cool, clean air and easy walking trails", "Cliff-edge viewpoints above the clouds", "Quiet pine and eucalyptus forests", "A good pairing with Munnar or Thekkady"],
  places: [
    ["Kodaikanal Lake", "Lake", "A star-shaped lake with a walking path and boat rides."],
    ["Coaker’s Walk", "Viewpoint", "A cliffside path looking down over the plains."],
    ["Pillar Rocks", "Scenery", "Three towering granite rocks rising from the valley."],
    ["Guna Caves", "Landmark", "Deep crevices between rock pillars, set in a pine forest."],
    ["Bryant Park", "Gardens", "A botanical garden beside the lake, famous for flower shows."],
    ["Pine Forest", "Nature", "Tall, tidy rows of pines, popular for photographs and quiet walks."]
  ],
  days: ["Drive up from Kerala or Madurai and check in, with an evening walk around the lake.", "Coaker’s Walk, Pillar Rocks, Guna Caves and the pine forest.", "Bryant Park and a relaxed morning before the drive back."]
};
DEST.kanyakumari = {
  name: "Kanyakumari", label: "Kanyakumari — 2N/3D", tag: "2 nights · 3 days", price: "₹15,000",
  tagline: "India’s southern tip, where three seas meet at sunrise.",
  facts: [["From Trivandrum", "≈90 km · 2.5 hrs"], ["Coastline", "Three seas meet"], ["Best time", "Oct – Mar"], ["State", "Tamil Nadu"]],
  highlights: ["Sunrise and sunset from the same shoreline", "A short ferry to the island memorials", "Easy drive from Kovalam or Trivandrum", "Temples and a Kerala-style palace on the way"],
  places: [
    ["Vivekananda Rock Memorial", "Landmark", "A memorial on a rock island, reached by a short ferry."],
    ["Thiruvalluvar Statue", "Landmark", "A tall stone statue of the Tamil poet on the neighbouring islet."],
    ["Sunrise & Sunset Points", "Scenery", "The shoreline where the sun rises and sets over the sea."],
    ["Kumari Amman Temple", "Temple", "A seaside temple dedicated to the goddess Kanyakumari."],
    ["Padmanabhapuram Palace", "Heritage", "A carved-teak palace in the Kerala style, once a royal seat."],
    ["Suchindram Temple", "Temple", "A temple known for its tall gopuram and carved pillars."]
  ],
  days: ["Pickup from Trivandrum or Kovalam, stop at Padmanabhapuram Palace, reach Kanyakumari for sunset.", "Sunrise, ferry to the Rock Memorial and Thiruvalluvar Statue, Kumari Amman Temple.", "Suchindram Temple, then the return drive."]
};
DEST.coorg = {
  name: "Coorg", label: "Coorg — 3N/4D", tag: "3 nights · 4 days", price: "₹24,500",
  tagline: "Coffee estates, waterfalls and misty hills in Karnataka.",
  facts: [["From Mysuru", "≈120 km · 3 hrs"], ["Elevation", "≈1,100 m"], ["Best time", "Oct – Mar"], ["State", "Karnataka"]],
  highlights: ["Walks through coffee and pepper estates", "Waterfalls at their fullest after the monsoon", "Time with elephants at a riverside camp", "A colourful Tibetan monastery on the way"],
  places: [
    ["Abbey Falls", "Waterfall", "A waterfall tucked into a coffee and spice plantation."],
    ["Raja’s Seat", "Viewpoint", "A garden viewpoint over the hills, popular at sunset."],
    ["Dubare Elephant Camp", "Wildlife", "A riverside camp where visitors can watch and help bathe elephants."],
    ["Namdroling Monastery", "Heritage", "A large Tibetan monastery with golden statues at Bylakuppe."],
    ["Talakaveri", "Pilgrimage", "The source of the river Kaveri, on a hilltop."],
    ["Coffee Estate Walk", "Plantation", "A guided walk through coffee, pepper and cardamom."]
  ],
  days: ["Drive from Kerala or Mysuru to Coorg, with a stop at Namdroling Monastery.", "Abbey Falls, Raja’s Seat and an estate walk.", "Dubare Elephant Camp and the Cauvery riverside.", "Talakaveri and the return drive."]
};
var PLAN_ORDER = ["munnar", "alleppey", "kovalam", "thekkady", "kochi", "ooty", "kodaikanal", "kanyakumari", "coorg"];
var selectedPlans = [];

function planLabel(id) { return DEST[id].label; }

function togglePlan(id) {
  var i = selectedPlans.indexOf(id);
  if (i > -1) selectedPlans.splice(i, 1); else selectedPlans.push(id);
  syncPlans();
}

function syncPlans() {
  document.querySelectorAll("[data-add]").forEach(function (b) {
    var on = selectedPlans.indexOf(b.dataset.add) > -1;
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on ? "true" : "false");
    b.textContent = on ? "✓ In my plan" : "+ Add to plan";
  });
  document.querySelectorAll("#p-chips .chip").forEach(function (c) {
    var on = selectedPlans.indexOf(c.dataset.id) > -1;
    c.classList.toggle("on", on);
    c.setAttribute("aria-pressed", on ? "true" : "false");
  });
  var dmAdd = document.getElementById("dm-add");
  if (dmAdd && dmAdd.dataset.id) {
    var inPlan = selectedPlans.indexOf(dmAdd.dataset.id) > -1;
    dmAdd.textContent = inPlan ? "✓ In my plan" : "+ Add to my plan";
    dmAdd.classList.toggle("on", inPlan);
  }
  document.body.classList.toggle("has-plans", selectedPlans.length > 0);
  var tray = document.getElementById("plan-tray");
  if (tray) {
    tray.classList.toggle("show", selectedPlans.length > 0);
    document.getElementById("tray-count").textContent =
      selectedPlans.length + (selectedPlans.length === 1 ? " plan selected" : " plans selected");
    document.getElementById("tray-names").textContent = selectedPlans
      .map(function (id) { return DEST[id].name; }).join(" · ");
  }
}

function goToBooking() {
  var tab = document.querySelector('.tab[data-tab="package"]');
  if (tab) tab.click();
  var book = document.getElementById("book");
  if (book) book.scrollIntoView({ behavior: "smooth", block: "start" });
}

// Chips in the booking form (multi-select)
(function () {
  var wrap = document.getElementById("p-chips");
  if (!wrap) return;
  PLAN_ORDER.forEach(function (id) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "chip";
    b.dataset.id = id;
    b.setAttribute("aria-pressed", "false");
    b.textContent = DEST[id].label;
    b.addEventListener("click", function () { togglePlan(id); });
    wrap.appendChild(b);
  });
})();

// Card buttons + whole-card click
document.querySelectorAll(".pkg").forEach(function (card) {
  var id = card.dataset.id;
  card.addEventListener("click", function (e) {
    var add = e.target.closest("[data-add]");
    if (add) { togglePlan(id); return; }
    openDest(id, card.querySelector("[data-open]"));
  });
});

// Tray buttons
(function () {
  var go = document.getElementById("tray-go");
  var clr = document.getElementById("tray-clear");
  if (go) go.addEventListener("click", goToBooking);
  if (clr) clr.addEventListener("click", function () { selectedPlans = []; syncPlans(); });
})();

// ---- Modal ----
var dm = document.getElementById("dest-modal");
var dmLastFocus = null;

function openDest(id, trigger) {
  var d = DEST[id];
  if (!d || !dm) return;
  dmLastFocus = trigger || document.activeElement;
  var card = document.querySelector('.pkg[data-id="' + id + '"]');
  var img = card && card.querySelector(".pkg-art img");
  var artClass = card ? card.querySelector(".pkg-art").className.replace("pkg-art", "").trim() : "";

  var facts = d.facts.map(function (f) {
    return '<div><span>' + f[0] + '</span><strong>' + f[1] + '</strong></div>';
  }).join("");
  var highlights = d.highlights.map(function (h) { return "<li>" + h + "</li>"; }).join("");
  var places = d.places.map(function (p, i) {
    return '<article class="dm-place"><span class="dm-num">' + (i + 1 < 10 ? "0" : "") + (i + 1) +
      '</span><span class="dm-type">' + p[1] + "</span><h4>" + p[0] + "</h4><p>" + p[2] + "</p></article>";
  }).join("");
  var days = d.days.map(function (t, i) {
    return "<li><b>" + (d.days.length > 1 ? "Day " + (i + 1) : "Itinerary") + "</b><span>" + t + "</span></li>";
  }).join("");

  dm.querySelector(".dm-panel").innerHTML =
    '<button class="dm-close" type="button" id="dm-close" aria-label="Close">×</button>' +
    '<div class="dm-hero ' + artClass + '">' +
      (img ? '<img src="' + img.getAttribute("src") + '" alt="" onerror="this.remove()">' : "") +
      '<div class="dm-hero-copy"><span class="dm-tag">' + d.tag + '</span><h2 id="dm-title">' + d.name +
      "</h2><p>" + d.tagline + "</p></div></div>" +
    '<div class="dm-body">' +
      '<div class="dm-facts">' + facts + "</div>" +
      '<h3>Why this route</h3><ul class="dm-list">' + highlights + "</ul>" +
      '<h3>Places you’ll see</h3><div class="dm-places">' + places + "</div>" +
      '<h3>How the days run</h3><ol class="dm-days">' + days + "</ol>" +
    "</div>" +
    '<div class="dm-foot"><div class="dm-price"><small>From</small> <strong>' + d.price +
      '</strong><small> · car, driver, fuel &amp; tolls included</small></div>' +
      '<div class="dm-actions"><button type="button" class="add-btn" id="dm-add" data-id="' + id + '"></button>' +
      '<button type="button" class="btn btn-gold" id="dm-book">Reserve this plan</button></div></div>';

  document.getElementById("dm-close").addEventListener("click", closeDest);
  document.getElementById("dm-add").addEventListener("click", function () { togglePlan(id); });
  document.getElementById("dm-book").addEventListener("click", function () {
    if (selectedPlans.indexOf(id) === -1) selectedPlans.push(id);
    syncPlans();
    closeDest(true);
    goToBooking();
  });

  dm.hidden = false;
  document.body.classList.add("modal-open");
  dm.querySelector(".dm-panel").scrollTop = 0;
  syncPlans();
  document.getElementById("dm-close").focus();
}

function closeDest(skipFocus) {
  if (!dm || dm.hidden) return;
  dm.hidden = true;
  document.body.classList.remove("modal-open");
  if (skipFocus !== true && dmLastFocus && dmLastFocus.focus) dmLastFocus.focus();
}

if (dm) {
  dm.addEventListener("click", function (e) { if (e.target === dm) closeDest(); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeDest();
    if (e.key === "Tab" && !dm.hidden) {
      var f = dm.querySelectorAll("button");
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });
}
syncPlans();

// ============================================================
// Scroll-drawn trail + heading squiggles
// ============================================================
(function () {
  var main = document.getElementById("top");
  if (!main) return;
  var NS = "http://www.w3.org/2000/svg";
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "trail");
  svg.setAttribute("aria-hidden", "true");
  var base = document.createElementNS(NS, "path");
  base.setAttribute("class", "trail-base");
  var line = document.createElementNS(NS, "path");
  line.setAttribute("class", "trail-line");
  svg.appendChild(base);
  svg.appendChild(line);
  main.appendChild(svg);
  var dot = document.createElement("span");
  dot.className = "trail-dot";
  dot.setAttribute("aria-hidden", "true");
  main.appendChild(dot);

  var len = 0, y0 = 0, y1 = 0, ticking = false, timer = null;

  function build() {
    var W = main.offsetWidth, H = main.offsetHeight;
    svg.setAttribute("width", W);
    svg.setAttribute("height", H);
    svg.setAttribute("viewBox", "0 0 " + W + " " + H);
    // Swings between the page margins, one bend per section
    var P = [[.5, .1], [.95, .2], [.05, .34], [.95, .48], [.05, .63], [.95, .78], [.5, .93]];
    var d = "M" + P[0][0] * W + " " + P[0][1] * H;
    for (var i = 1; i < P.length; i++) {
      var a = P[i - 1], b = P[i], my = ((a[1] + b[1]) / 2) * H;
      d += " C" + a[0] * W + " " + my + " " + b[0] * W + " " + my + " " + b[0] * W + " " + b[1] * H;
    }
    base.setAttribute("d", d);
    line.setAttribute("d", d);
    len = line.getTotalLength();
    y0 = P[0][1] * H;
    y1 = P[P.length - 1][1] * H;
    line.style.strokeDasharray = len;
    update();
  }

  // Find how far along the path we are for a given page y (the path only moves downward)
  function lengthAtY(target) {
    var lo = 0, hi = len;
    for (var i = 0; i < 18; i++) {
      var mid = (lo + hi) / 2;
      if (line.getPointAtLength(mid).y < target) lo = mid; else hi = mid;
    }
    return hi;
  }

  function update() {
    ticking = false;
    if (!len) return;
    if (prefersReducedMotion) {
      line.style.strokeDashoffset = 0;
      dot.style.opacity = 0;
      return;
    }
    var r = main.getBoundingClientRect();
    var target = Math.min(Math.max(window.innerHeight * 0.65 - r.top, y0), y1);
    var L = lengthAtY(target);
    line.style.strokeDashoffset = len - L;
    var pt = line.getPointAtLength(L);
    dot.style.transform = "translate(" + pt.x + "px," + pt.y + "px)";
    dot.style.opacity = target <= y0 + 2 || target >= y1 - 2 ? 0 : 1;
  }

  window.addEventListener("scroll", function () {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }, { passive: true });
  window.addEventListener("resize", function () {
    clearTimeout(timer);
    timer = setTimeout(build, 150);
  });
  window.addEventListener("load", build);
  build();

  // Hand-drawn squiggle under section headings that draws itself on entry
  document.querySelectorAll(".head h2, .story h2").forEach(function (h) {
    h.insertAdjacentHTML("afterend",
      '<svg class="squiggle" viewBox="0 0 220 14" aria-hidden="true"><path pathLength="1" d="M2 9 C 30 0, 50 14, 80 7 S 140 0, 170 8 S 205 12, 218 5"/></svg>');
  });
  var squiggles = document.querySelectorAll(".squiggle");
  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    var sio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("draw"); sio.unobserve(en.target); }
      });
    }, { threshold: 0.6 });
    squiggles.forEach(function (s) { sio.observe(s); });
  } else {
    squiggles.forEach(function (s) { s.classList.add("draw"); });
  }
})();

// ============================================================
// Card hover effects
//  - Packages: gold outline draws around the arch, a glow follows the cursor,
//    and an "Explore" lens trails the pointer over the photo
//  - Fleet: a dashed road runs under the car on hover
// ============================================================
(function () {
  var NS = "http://www.w3.org/2000/svg";
  var canHover = window.matchMedia && window.matchMedia("(hover: hover)").matches;

  function archPath(w, h) {
    var i = 9, R = (w - 2 * i) / 2, b = h - i;
    return "M" + i + " " + (b - 14) + " L" + i + " " + (i + R) +
      " A" + R + " " + R + " 0 0 1 " + (w - i) + " " + (i + R) +
      " L" + (w - i) + " " + (b - 14) +
      " Q" + (w - i) + " " + b + " " + (w - i - 14) + " " + b +
      " L" + (i + 14) + " " + b + " Q" + i + " " + b + " " + i + " " + (b - 14) + " Z";
  }

  document.querySelectorAll(".pkg").forEach(function (card) {
    var art = card.querySelector(".pkg-art");
    if (!art) return;

    var svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "pkg-ring");
    svg.setAttribute("aria-hidden", "true");
    var path = document.createElementNS(NS, "path");
    svg.appendChild(path);
    art.appendChild(svg);

    var glow = document.createElement("span");
    glow.className = "pkg-glow";
    glow.setAttribute("aria-hidden", "true");
    card.appendChild(glow);

    var lens = document.createElement("span");
    lens.className = "pkg-lens";
    lens.setAttribute("aria-hidden", "true");
    lens.innerHTML = "<i>Explore</i>";
    art.appendChild(lens);

    var size = "";
    function fit() {
      var w = art.offsetWidth, h = art.offsetHeight;
      if (w + "x" + h === size) return;
      size = w + "x" + h;
      svg.setAttribute("viewBox", "0 0 " + w + " " + h);
      path.setAttribute("d", archPath(w, h));
      var L = path.getTotalLength();
      path.style.strokeDasharray = L;
      path.style.setProperty("--len", L);
    }

    card.addEventListener("mouseenter", fit);
    card.addEventListener("focusin", fit);

    if (canHover && !prefersReducedMotion) {
      var raf = null;
      card.addEventListener("mousemove", function (e) {
        if (raf) return;
        raf = requestAnimationFrame(function () {
          raf = null;
          var c = card.getBoundingClientRect();
          card.style.setProperty("--mx", e.clientX - c.left + "px");
          card.style.setProperty("--my", e.clientY - c.top + "px");
          var a = art.getBoundingClientRect();
          lens.style.setProperty("--lx", e.clientX - a.left + "px");
          lens.style.setProperty("--ly", e.clientY - a.top + "px");
        });
      });
    }
  });

  document.querySelectorAll(".fleet-stage").forEach(function (stage) {
    var road = document.createElement("span");
    road.className = "road";
    road.setAttribute("aria-hidden", "true");
    stage.appendChild(road);
  });
})();

// ============================================================
// Preloader, offer ribbon, floating buttons, fare estimate,
// reviews carousel, rise-in for new sections
// ============================================================
(function () {
  // ---- Preloader: wave logo draws, then fades once the page has loaded ----
  var pre = document.getElementById("preloader");
  if (pre) {
    var started = Date.now();
    var hidePre = function () {
      if (pre.classList.contains("done")) return;
      var wait = Math.max(0, 900 - (Date.now() - started));
      setTimeout(function () {
        pre.classList.add("done");
        setTimeout(function () { if (pre.parentNode) pre.parentNode.removeChild(pre); }, 700);
      }, wait);
    };
    if (document.readyState === "complete") hidePre();
    else window.addEventListener("load", hidePre);
    setTimeout(hidePre, 4000); // never trap the visitor behind it
  }

  // ---- Offer ribbon ----
  var ribbon = document.getElementById("ribbon");
  var ribbonX = document.getElementById("ribbon-x");
  try { if (sessionStorage.getItem("kayal-ribbon") === "off" && ribbon) ribbon.remove(); } catch (e) {}
  if (ribbon && ribbonX) {
    ribbonX.addEventListener("click", function () {
      ribbon.classList.add("gone");
      setTimeout(function () { ribbon.remove(); window.dispatchEvent(new Event("resize")); }, 400);
      try { sessionStorage.setItem("kayal-ribbon", "off"); } catch (e) {}
    });
  }

  // ---- Floating WhatsApp button uses the same business number ----
  var wa = document.getElementById("fab-wa");
  if (wa && typeof WHATSAPP_BUSINESS_NUMBER !== "undefined") {
    wa.href = "https://wa.me/" + WHATSAPP_BUSINESS_NUMBER + "?text=" +
      encodeURIComponent("Hi Kayal, I’d like to plan a trip in Kerala.");
  }
  var fab = document.getElementById("fab");
  if (fab) {
    var fabCheck = function () { fab.classList.toggle("show", window.scrollY > 320); };
    window.addEventListener("scroll", fabCheck, { passive: true });
    fabCheck();
  }

  // ---- Fare estimator (EDIT these rates to match your real pricing) ----
  // Order matches the car dropdown: Sedan, SUV, Luxury sedan, Tempo Traveller
  var RATE_PER_KM = [13, 19, 30, 24];
  var MIN_FARE = [800, 1200, 2000, 1800];
  var route = document.getElementById("t-route");
  var kmField = document.getElementById("km-field");
  var kmInput = document.getElementById("t-km");
  var car = document.getElementById("t-car");
  var out = document.getElementById("t-est");
  var pick = document.getElementById("t-pickup");
  var drop = document.getElementById("t-drop");

  function estimate() {
    if (!route || !out) return;
    var km = 0;
    if (route.value === "custom") km = parseFloat(kmInput.value) || 0;
    else if (route.value) km = parseFloat(route.value.split("|")[2]) || 0;
    if (!km) {
      window.kayalEstimate = "";
      out.textContent = "Pick a route and a car to see an indicative fare.";
      out.classList.remove("has");
      return;
    }
    var i = car.selectedIndex;
    var fare = Math.max(MIN_FARE[i], km * RATE_PER_KM[i]);
    fare = Math.round(fare / 50) * 50;
    var txt = "₹" + fare.toLocaleString("en-IN");
    window.kayalEstimate = "about " + txt + " one way (indicative)";
    out.innerHTML = "Estimated fare <strong>≈ " + txt + "</strong> one way · fuel &amp; tolls included. Final fare confirmed at booking.";
    out.classList.add("has");
  }
  if (route) {
    route.addEventListener("change", function () {
      kmField.hidden = route.value !== "custom";
      if (route.value && route.value !== "custom") {
        var p = route.value.split("|");
        pick.value = p[0];
        drop.value = p[1];
      }
      estimate();
    });
    kmInput.addEventListener("input", estimate);
    car.addEventListener("change", estimate);
  }

  // ---- Reviews carousel ----
  var rv = document.getElementById("rv");
  if (rv) {
    var slides = rv.querySelectorAll(".rv-slide");
    var dots = document.getElementById("rv-dots");
    var idx = 0, timer = null, paused = false;
    slides.forEach(function (_, i) {
      var b = document.createElement("button");
      b.type = "button";
      b.className = "rv-dot";
      b.setAttribute("aria-label", "Show review " + (i + 1));
      b.addEventListener("click", function () { show(i); restart(); });
      dots.appendChild(b);
    });
    function show(n) {
      idx = (n + slides.length) % slides.length;
      slides.forEach(function (s, i) { s.classList.toggle("active", i === idx); });
      dots.querySelectorAll(".rv-dot").forEach(function (d, i) {
        d.classList.toggle("on", i === idx);
        d.setAttribute("aria-current", i === idx ? "true" : "false");
      });
    }
    function restart() {
      clearInterval(timer);
      if (!prefersReducedMotion) timer = setInterval(function () { if (!paused) show(idx + 1); }, 6500);
    }
    document.getElementById("rv-prev").addEventListener("click", function () { show(idx - 1); restart(); });
    document.getElementById("rv-next").addEventListener("click", function () { show(idx + 1); restart(); });
    rv.addEventListener("mouseenter", function () { paused = true; });
    rv.addEventListener("mouseleave", function () { paused = false; });
    rv.addEventListener("focusin", function () { paused = true; });
    rv.addEventListener("focusout", function () { paused = false; });
    var sx = null;
    rv.addEventListener("touchstart", function (e) { sx = e.touches[0].clientX; }, { passive: true });
    rv.addEventListener("touchend", function (e) {
      if (sx === null) return;
      var dx = e.changedTouches[0].clientX - sx;
      if (Math.abs(dx) > 40) { show(idx + (dx < 0 ? 1 : -1)); restart(); }
      sx = null;
    });
    show(0);
    restart();
  }

  // ---- Rise-in + line draw for the new sections ----
  var rise = document.querySelectorAll("[data-rise]");
  var stepsLine = document.querySelector(".steps-line");
  var targets = Array.prototype.slice.call(rise);
  if (stepsLine) targets.push(stepsLine);
  if ("IntersectionObserver" in window && !prefersReducedMotion) {
    var rio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add("in-view"); rio.unobserve(en.target); }
      });
    }, { threshold: 0.25 });
    targets.forEach(function (el, i) {
      if (el.hasAttribute("data-rise")) el.style.transitionDelay = (i % 3) * 110 + "ms";
      rio.observe(el);
    });
  } else {
    targets.forEach(function (el) { el.classList.add("in-view"); });
  }

  // FAQ open/close changes page height, so let the scroll trail re-measure
  document.querySelectorAll(".faq-item").forEach(function (d) {
    d.addEventListener("toggle", function () {
      setTimeout(function () { window.dispatchEvent(new Event("resize")); }, 60);
    });
  });
})();

// ============================================================
// First-visit offers: dialog-style pages that flip away one by one
// ============================================================
(function () {
  var box = document.getElementById("offers");
  if (!box) return;
  var pages = Array.prototype.slice.call(box.querySelectorAll(".offer-page"));
  var dots = document.getElementById("offer-dots");
  var cur = 0, busy = false, lastFocus = null, isOpen = false;

  pages.forEach(function (p, i) {
    p.querySelector(".offer-count").textContent = "Offer " + (i + 1) + " of " + pages.length;
    var d = document.createElement("span");
    d.className = "offer-dot";
    dots.appendChild(d);
  });
  var dotEls = dots.querySelectorAll(".offer-dot");

  function paint() {
    pages.forEach(function (p, i) {
      p.classList.toggle("top", i === cur);
      p.classList.toggle("peek", i === cur + 1);
      p.setAttribute("aria-hidden", i === cur ? "false" : "true");
      var nx = p.querySelector(".offer-next");
      nx.textContent = i === pages.length - 1 ? "Close" : "Next offer →";
      p.querySelectorAll("button").forEach(function (b) { b.tabIndex = i === cur ? 0 : -1; });
    });
    dotEls.forEach(function (d, i) { d.classList.toggle("on", i === cur); });
  }

  function focusTop() {
    var b = pages[cur].querySelector(".btn");
    if (b) b.focus();
  }

  function openOffers(trigger) {
    if (isOpen) return;
    isOpen = true;
    lastFocus = trigger || document.activeElement;
    pages.forEach(function (p) { p.classList.remove("flipped", "gone"); });
    cur = 0;
    busy = false;
    box.hidden = false;
    box.classList.remove("closing");
    document.body.classList.add("modal-open");
    paint();
    setTimeout(focusTop, 60);
  }

  function closeAll() {
    if (!isOpen) return;
    isOpen = false;
    box.classList.add("closing");
    setTimeout(function () {
      box.hidden = true;
      box.classList.remove("closing");
      document.body.classList.remove("modal-open");
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }, 450);
  }

  // Flip the current page away like a turning page, then reveal the next one
  function flipNext() {
    if (busy || !isOpen) return;
    var page = pages[cur];
    if (cur === pages.length - 1) { closeAll(); return; }
    busy = true;
    page.classList.add("flipped");
    setTimeout(function () { cur += 1; paint(); }, prefersReducedMotion ? 0 : 320);
    setTimeout(function () {
      page.classList.add("gone");
      busy = false;
      focusTop();
    }, prefersReducedMotion ? 200 : 950);
  }

  pages.forEach(function (p) {
    p.querySelector(".offer-next").addEventListener("click", flipNext);
    p.querySelector(".offer-x").addEventListener("click", flipNext);
    var go = p.querySelector("[data-action]");
    go.addEventListener("click", function () {
      if (go.dataset.action === "packages") {
        closeAll();
        var pk = document.getElementById("packages");
        if (pk) setTimeout(function () { pk.scrollIntoView({ behavior: "smooth" }); }, 480);
      } else {
        var text = "Hi Kayal, I’d like to claim this offer: " + p.dataset.offer;
        window.open("https://wa.me/" + WHATSAPP_BUSINESS_NUMBER + "?text=" + encodeURIComponent(text), "_blank");
        closeAll();
      }
    });
  });
  document.getElementById("offer-skip").addEventListener("click", closeAll);
  box.addEventListener("click", function (e) { if (e.target === box) closeAll(); });

  document.addEventListener("keydown", function (e) {
    if (!isOpen) return;
    if (e.key === "Escape") { closeAll(); return; }
    if (e.key === "Tab") {
      var f = Array.prototype.slice.call(pages[cur].querySelectorAll("button"))
        .concat(document.getElementById("offer-skip"));
      var first = f[0], last = f[f.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  document.querySelectorAll("[data-open-offers]").forEach(function (a) {
    a.addEventListener("click", function (e) { e.preventDefault(); openOffers(a); });
  });

  // Show once, on the visitor's first visit. Add ?offers to the address to force it (handy for testing).
  // Timed from DOMContentLoaded, not "load", so slow images or fonts can't delay it.
  var seen = false;
  try { seen = localStorage.getItem("kayal-offers-seen") === "1"; } catch (e) {}
  var forced = /[?&]offers(\b|=)/.test(location.search);
  if (!seen || forced) {
    var launch = function () {
      setTimeout(function () {
        openOffers(null);
        try { localStorage.setItem("kayal-offers-seen", "1"); } catch (e) {}
      }, 2200);
    };
    if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", launch);
    else launch();
  }
})();

// Photos that haven't been added yet: hide the broken-image text so the gradient behind shows cleanly
document.querySelectorAll(".pkg-art img, .fleet-stage img").forEach(function (img) {
  var hide = function () { img.classList.add("img-missing"); };
  if (img.complete && img.naturalWidth === 0 && img.getAttribute("src")) hide();
  img.addEventListener("error", hide);
  img.addEventListener("load", function () { img.classList.remove("img-missing"); });
});

// ============================================================
// New hero: rotating destination word + pointer parallax
// ============================================================
(function () {
  var stage = document.getElementById("stage");
  if (!stage) return;

  var words = stage.querySelectorAll(".rotor span");
  var w = 0;
  if (words.length) {
    words[0].classList.add("on");
    if (!prefersReducedMotion) {
      setInterval(function () {
        var cur = words[w];
        cur.classList.remove("on");
        cur.classList.add("out");
        w = (w + 1) % words.length;
        words[w].classList.remove("out");
        words[w].classList.add("on");
        setTimeout(function () { cur.classList.remove("out"); }, 600);
      }, 2400);
    }
  }

  var scene = stage.querySelector(".scene");
  if (prefersReducedMotion && scene && scene.pauseAnimations) scene.pauseAnimations();

  if (prefersReducedMotion || !supportsHover) return;
  var layers = Array.prototype.slice.call(stage.querySelectorAll("[data-depth]"));
  var tx = 0, ty = 0, cx = 0, cy = 0, running = false;

  function step() {
    cx += (tx - cx) * 0.08;
    cy += (ty - cy) * 0.08;
    layers.forEach(function (l) {
      var d = parseFloat(l.getAttribute("data-depth"));
      l.style.transform = "translate(" + (-cx * d).toFixed(2) + "px," + (-cy * d * 0.6).toFixed(2) + "px)";
    });
    if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) requestAnimationFrame(step);
    else running = false;
  }
  function kick() { if (!running) { running = true; requestAnimationFrame(step); } }

  stage.addEventListener("mousemove", function (e) {
    var r = stage.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width - 0.5;
    ty = (e.clientY - r.top) / r.height - 0.5;
    kick();
  });
  stage.addEventListener("mouseleave", function () { tx = 0; ty = 0; kick(); });
})();

// ============================================================
// Voyage hero: tap a stop, the car drives there, the card updates
// ============================================================
(function () {
  var root = document.getElementById("voyage");
  if (!root || typeof DEST === "undefined") return;

  var IDS = ["kochi", "alleppey", "munnar", "thekkady", "kovalam"];
  var LABELS = ["Fort Kochi", "Alleppey", "Munnar", "Thekkady", "Kovalam"];
  var FRAC = [0, 0.27, 0.52, 0.77, 1];
  var NS = "http://www.w3.org/2000/svg";
  var base = root.querySelector(".route-base");
  var done = root.querySelector(".route-done");
  var pinsG = root.querySelector(".pins");
  var car = root.querySelector(".v-car");
  var card = document.getElementById("v-card");
  var progress = document.getElementById("v-progress");
  var len = base.getTotalLength();
  var lens = FRAC.map(function (f) { return f * len; });
  var cur = -1, curLen = 0, tween = null, segs = [];

  done.style.strokeDasharray = len;

  // Pins sit on the route at fixed fractions of its length
  var pins = IDS.map(function (id, i) {
    var p = base.getPointAtLength(lens[i]);
    var g = document.createElementNS(NS, "g");
    g.setAttribute("class", "pin");
    g.setAttribute("role", "button");
    g.setAttribute("tabindex", "0");
    g.setAttribute("aria-label", "Preview " + DEST[id].name);
    g.setAttribute("transform", "translate(" + p.x.toFixed(1) + " " + p.y.toFixed(1) + ")");
    var left = p.x < 340;
    g.innerHTML = '<circle class="pin-ring" r="16"></circle><circle class="pin-dot" r="7"></circle>' +
      '<text x="' + (left ? 18 : -18) + '" y="5" text-anchor="' + (left ? "start" : "end") + '">' + LABELS[i] + "</text>";
    g.addEventListener("click", function () { select(i, true); });
    g.addEventListener("keydown", function (e) {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(i, true); }
    });
    pinsG.appendChild(g);
    return g;
  });

  // Story-style progress bars under the card
  IDS.forEach(function (id, i) {
    var b = document.createElement("button");
    b.type = "button";
    b.className = "v-seg";
    b.setAttribute("aria-label", "Show " + LABELS[i]);
    b.innerHTML = "<span></span>";
    b.addEventListener("click", function () { select(i, true); });
    progress.appendChild(b);
    segs.push(b.firstChild);
  });

  function setCar(L) {
    curLen = L;
    var p = base.getPointAtLength(L);
    var a = base.getPointAtLength(Math.max(0, L - 2));
    var b = base.getPointAtLength(Math.min(len, L + 2));
    var ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
    var dir = Math.abs(ang) > 90 ? -1 : 1;                 // face the way it is travelling
    var tilt = Math.max(-28, Math.min(28, dir === 1 ? ang : ang > 0 ? ang - 180 : ang + 180));
    car.setAttribute("transform", "translate(" + p.x.toFixed(1) + " " + p.y.toFixed(1) + ") rotate(" + tilt.toFixed(1) + ") translate(0 -24) scale(" + dir + " 1)");
    done.style.strokeDashoffset = len - L;
  }

  function driveTo(target) {
    if (tween) cancelAnimationFrame(tween);
    if (prefersReducedMotion) { setCar(target); return; }
    var from = curLen, t0 = null, dur = 1300;
    function frame(t) {
      if (t0 === null) t0 = t;
      var k = Math.min((t - t0) / dur, 1);
      var e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      setCar(from + (target - from) * e);
      if (k < 1) tween = requestAnimationFrame(frame);
    }
    tween = requestAnimationFrame(frame);
  }

  function fillCard(i) {
    var d = DEST[IDS[i]];
    card.querySelector(".v-count").textContent = "0" + (i + 1) + " / 0" + IDS.length;
    card.querySelector(".v-tag").textContent = d.tag;
    card.querySelector(".v-name").textContent = d.name;
    card.querySelector(".v-line").textContent = d.tagline;
    card.querySelector(".v-facts").innerHTML = d.facts.slice(0, 2).map(function (f) {
      return "<span>" + f[0] + "<b>" + f[1] + "</b></span>";
    }).join("");
    card.querySelector(".v-add").setAttribute("data-add", IDS[i]);
    if (typeof syncPlans === "function") syncPlans();
  }

  var elapsed = 0;
  function select(i, manual) {
    if (i === cur) { if (manual) openDest(IDS[i], card.querySelector(".v-explore")); return; }
    var first = cur === -1;
    cur = i;
    elapsed = 0;
    pins.forEach(function (p, k) { p.classList.toggle("on", k === i); });
    driveTo(lens[i]);
    if (first || prefersReducedMotion) { fillCard(i); return; }
    card.classList.add("swap");
    setTimeout(function () { fillCard(i); card.classList.remove("swap"); }, 220);
  }

  card.querySelector(".v-explore").addEventListener("click", function (e) {
    openDest(IDS[cur], e.currentTarget);
  });
  card.querySelector(".v-add").addEventListener("click", function () { togglePlan(IDS[cur]); });

  setCar(0);
  select(0, false);

  // Gentle autoplay: pauses on hover/focus, when off-screen, or while a dialog is open
  if (prefersReducedMotion) return;
  var DUR = 5200, last = 0, paused = false, visible = true;
  var zone = root.querySelector(".v-right");
  ["mouseenter", "focusin"].forEach(function (ev) { zone.addEventListener(ev, function () { paused = true; }); });
  ["mouseleave", "focusout"].forEach(function (ev) { zone.addEventListener(ev, function () { paused = false; }); });
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(root);
  }
  function loop(t) {
    var dt = last ? Math.min(t - last, 100) : 0;
    last = t;
    if (!paused && visible && !document.hidden && !document.body.classList.contains("modal-open")) elapsed += dt;
    if (elapsed >= DUR) select((cur + 1) % IDS.length, false);
    segs.forEach(function (s, k) {
      s.style.setProperty("--fill", (k < cur ? 100 : k === cur ? Math.min(elapsed / DUR, 1) * 100 : 0) + "%");
    });
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);
})();

// "Popular taxi routes": tapping a route prefills the transfer form and shows its fare estimate
document.querySelectorAll(".route-card a[data-route]").forEach(function (a) {
  a.addEventListener("click", function (e) {
    e.preventDefault();
    var tab = document.querySelector('.tab[data-tab="transfer"]');
    if (tab) tab.click();
    var sel = document.getElementById("t-route");
    if (sel) {
      sel.value = a.getAttribute("data-route");
      sel.dispatchEvent(new Event("change"));
    }
    var book = document.getElementById("book");
    if (book) book.scrollIntoView({ behavior: "smooth", block: "start" });
  });
});

// ============================================================
// Ticket hero: a fanned stack of trip passes
// ============================================================
(function () {
  var root = document.getElementById("th");
  var stack = document.getElementById("th-stack");
  if (!root || !stack || typeof DEST === "undefined") return;

  var TRIPS = [
    { id: "munnar", code: "MUN", city: "Munnar" },
    { id: "alleppey", code: "ALP", city: "Alleppey" },
    { id: "kovalam", code: "KVM", city: "Kovalam" },
    { id: "thekkady", code: "TEK", city: "Thekkady" },
    { id: "ooty", code: "OOT", city: "Ooty" }
  ];
  var N = TRIPS.length, cur = 0, tickets = [];
  var logo = '<svg viewBox="0 0 44 44" aria-hidden="true"><path d="M6 27c5-3 9-3 13 0s9 3 13 0"/><path d="M22 8v15"/><path d="M13 16c4 3 14 3 18 0"/></svg>';
  var car = '<svg viewBox="0 0 48 30" aria-hidden="true"><path d="M2 22q2-12 12-13h14q8 0 12 8l6 2q3 1 3 4v3H2z" fill="#C9A13C"/><path d="M15 11h12q5 0 8 6H13z" fill="#0B3B36"/><circle cx="14" cy="25" r="4.5" fill="#0B3B36"/><circle cx="37" cy="25" r="4.5" fill="#0B3B36"/></svg>';

  TRIPS.forEach(function (t) {
    var d = DEST[t.id];
    var el = document.createElement("article");
    el.className = "ticket";
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "-1");
    el.setAttribute("aria-label", "Explore " + d.name);
    el.innerHTML =
      '<div class="t-face">' +
        '<div class="t-top"><span class="t-brand">' + logo + 'Kayal</span><span class="t-pass">Chauffeur pass</span></div>' +
        '<div class="t-route"><div><b>COK</b><small>Kochi</small></div><div class="t-line"><i></i>' + car + '</div><div><b>' + t.code + '</b><small>' + t.city + '</small></div></div>' +
        '<div class="t-info">' +
          '<div><small>Trip</small><strong>' + d.tag + '</strong></div>' +
          '<div><small>' + d.facts[0][0] + '</small><strong>' + d.facts[0][1] + '</strong></div>' +
          '<div><small>' + d.facts[1][0] + '</small><strong>' + d.facts[1][1] + '</strong></div>' +
          '<div><small>Includes</small><strong>Fuel &amp; tolls</strong></div>' +
        '</div>' +
        '<p class="t-copy">' + d.tagline + '</p>' +
        '<div class="t-perf"></div>' +
        '<div class="t-stub"><span class="t-bars"></span><span class="t-go">Explore →</span></div>' +
      '</div>';
    el.addEventListener("click", function () {
      var pos = tickets.indexOf(el);
      var rel = (pos - cur + N) % N;
      if (rel === 0) openDest(t.id, el);
      else if (rel < 3) show(pos, true);
    });
    el.addEventListener("keydown", function (e) {
      if ((e.key === "Enter" || e.key === " ") && tickets.indexOf(el) === cur) { e.preventDefault(); openDest(t.id, el); }
      if (e.key === "ArrowRight") { e.preventDefault(); show(cur + 1, true); }
      if (e.key === "ArrowLeft") { e.preventDefault(); show(cur - 1, true); }
    });
    stack.appendChild(el);
    tickets.push(el);
  });

  var count = document.getElementById("th-count");
  var elapsed = 0;
  function show(i, manual) {
    cur = (i + N) % N;
    elapsed = 0;
    tickets.forEach(function (el, k) {
      var rel = (k - cur + N) % N;
      el.setAttribute("data-pos", rel);
      el.setAttribute("tabindex", rel === 0 ? "0" : "-1");
      el.setAttribute("aria-hidden", rel > 2 ? "true" : "false");
      if (rel !== 0) { var f = el.firstChild; f.style.transform = ""; }
    });
    count.textContent = "0" + (cur + 1) + " / 0" + N;
  }
  document.getElementById("th-prev").addEventListener("click", function () { show(cur - 1, true); });
  document.getElementById("th-next").addEventListener("click", function () { show(cur + 1, true); });
  show(0, false);

  if (prefersReducedMotion) return;

  // Autoplay: pauses on hover/focus, when off-screen, or while a dialog is open
  var paused = false, visible = true, last = 0, DUR = 5000;
  var zone = root.querySelector(".th-right");
  ["mouseenter", "focusin"].forEach(function (ev) { zone.addEventListener(ev, function () { paused = true; }); });
  ["mouseleave", "focusout"].forEach(function (ev) { zone.addEventListener(ev, function () { paused = false; }); });
  if ("IntersectionObserver" in window) new IntersectionObserver(function (en) { visible = en[0].isIntersecting; }).observe(root);
  (function loop(t) {
    var dt = last ? Math.min(t - last, 100) : 0;
    last = t;
    if (!paused && visible && !document.hidden && !document.body.classList.contains("modal-open")) elapsed += dt;
    if (elapsed >= DUR) show(cur + 1, false);
    requestAnimationFrame(loop);
  })(0);

  // Pointer effects: the front ticket tilts with a moving sheen; sun and hills drift for depth
  if (!supportsHover) return;
  var layers = Array.prototype.slice.call(root.querySelectorAll("[data-depth]"));
  var tx = 0, ty = 0, cx = 0, cy = 0, running = false;
  function step() {
    cx += (tx - cx) * 0.08; cy += (ty - cy) * 0.08;
    layers.forEach(function (l) {
      var d = parseFloat(l.getAttribute("data-depth"));
      l.style.transform = "translate(" + (-cx * d).toFixed(2) + "px," + (-cy * d * 0.5).toFixed(2) + "px)";
    });
    if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) requestAnimationFrame(step); else running = false;
  }
  root.addEventListener("mousemove", function (e) {
    var r = root.getBoundingClientRect();
    tx = (e.clientX - r.left) / r.width - 0.5; ty = (e.clientY - r.top) / r.height - 0.5;
    if (!running) { running = true; requestAnimationFrame(step); }
    var front = tickets[cur], face = front.firstChild, b = front.getBoundingClientRect();
    var px = (e.clientX - b.left) / b.width, py = (e.clientY - b.top) / b.height;
    if (px >= 0 && px <= 1 && py >= 0 && py <= 1) {
      face.style.transform = "perspective(900px) rotateX(" + ((0.5 - py) * 10).toFixed(2) + "deg) rotateY(" + ((px - 0.5) * 12).toFixed(2) + "deg)";
      face.style.setProperty("--mx", (px * 100).toFixed(1) + "%");
      face.style.setProperty("--my", (py * 100).toFixed(1) + "%");
    } else face.style.transform = "";
  });
  root.addEventListener("mouseleave", function () { tx = 0; ty = 0; if (!running) { running = true; requestAnimationFrame(step); } tickets[cur].firstChild.style.transform = ""; });
})();

// ============================================================
// 3D depth hero: the whole scene turns with the pointer
// ============================================================
(function () {
  var root = document.getElementById("dp");
  var world = document.getElementById("d-world");
  if (!root || !world) return;

  root.querySelectorAll(".d-pin").forEach(function (b) {
    b.addEventListener("click", function () { if (typeof openDest === "function") openDest(b.getAttribute("data-id"), b); });
  });

  if (prefersReducedMotion) {
    root.querySelectorAll("svg").forEach(function (s) { if (s.pauseAnimations) s.pauseAnimations(); });
    return;
  }

  var tx = 0, ty = 0, cx = 0, cy = 0, lastMove = -99999, visible = true;
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(root);

  root.addEventListener("mousemove", function (e) {
    var r = root.getBoundingClientRect();
    tx = ((e.clientX - r.left) / r.width - 0.5) * 2;
    ty = ((e.clientY - r.top) / r.height - 0.5) * 2;
    lastMove = performance.now();
  });
  root.addEventListener("mouseleave", function () { lastMove = performance.now() - 1500; });

  (function loop(t) {
    if (visible && !document.hidden) {
      if (t - lastMove > 2500) {            // idle (and on touch screens): a slow, gentle sway
        tx = Math.sin(t / 3200) * 0.55;
        ty = Math.cos(t / 4300) * 0.25;
      }
      cx += (tx - cx) * 0.06;
      cy += (ty - cy) * 0.06;
      world.style.transform = "rotateX(" + (-cy * 4.5).toFixed(3) + "deg) rotateY(" + (cx * 9).toFixed(3) + "deg)";
    }
    requestAnimationFrame(loop);
  })(0);
})();

// ============================================================
// Real 3D scene hero (built from CSS 3D solids, no libraries)
// ============================================================
(function () {
  var root = document.getElementById("w3");
  var world = document.getElementById("w3-world");
  if (!root || !world) return;

  var D2R = Math.PI / 180;
  function rgb(hex) { var n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function shade(hex, k) { var c = rgb(hex); return "rgb(" + Math.min(255, Math.round(c[0] * k)) + "," + Math.min(255, Math.round(c[1] * k)) + "," + Math.min(255, Math.round(c[2] * k)) + ")"; }
  function el(cls) { var d = document.createElement("div"); d.className = cls; return d; }
  function grp(x, y, z, extra) { var g = el("g"); g.style.transform = "translate3d(" + x + "px," + (-y) + "px," + z + "px)" + (extra ? " " + extra : ""); return g; }
  // centred face
  function face(w, h, bg, tf, extra) { var f = el("f" + (extra || "")); f.style.cssText = "width:" + w + "px;height:" + h + "px;margin:" + (-h / 2) + "px 0 0 " + (-w / 2) + "px;background:" + bg + ";transform:" + tf; return f; }
  // face whose bottom-centre sits on the origin
  function foot(w, h, bg, tf, clip, extra) { var f = el("f" + (extra || "")); f.style.cssText = "width:" + w + "px;height:" + h + "px;margin:" + (-h) + "px 0 0 " + (-w / 2) + "px;background:" + bg + ";transform-origin:50% 100%;transform:" + tf + (clip ? ";clip-path:" + clip : ""); return f; }

  function box(w, h, d, c, x, y, z, extra) {
    var top = c.top || c, side = c.side || c, g = grp(x || 0, y || 0, z || 0, extra), ty = "translateY(" + (-h / 2) + "px) ";
    g.appendChild(face(w, h, shade(side, .86), ty + "translateZ(" + d / 2 + "px)"));
    g.appendChild(face(w, h, shade(side, .62), ty + "rotateY(180deg) translateZ(" + d / 2 + "px)"));
    g.appendChild(face(d, h, shade(side, .74), ty + "rotateY(90deg) translateZ(" + w / 2 + "px)"));
    g.appendChild(face(d, h, shade(side, .68), ty + "rotateY(-90deg) translateZ(" + w / 2 + "px)"));
    g.appendChild(face(w, d, shade(top, 1.04), ty + "rotateX(90deg) translateZ(" + h / 2 + "px)"));
    g.appendChild(face(w, d, shade(side, .45), ty + "rotateX(-90deg) translateZ(" + h / 2 + "px)"));
    return g;
  }
  function light(ang) { return 0.6 + 0.4 * (0.5 + 0.5 * Math.cos((ang - 35) * D2R)); }
  function pyr(n, r, h, color, x, y, z, extra) {
    var g = grp(x || 0, y || 0, z || 0, extra), a = r * Math.cos(Math.PI / n), bw = 2 * r * Math.sin(Math.PI / n);
    var al = Math.atan2(a, h) / D2R, L = Math.sqrt(a * a + h * h);
    for (var i = 0; i < n; i++) {
      var ang = (360 / n) * i;
      g.appendChild(foot(bw + 0.6, L, shade(color, light(ang)), "rotateY(" + ang + "deg) translateZ(" + a + "px) rotateX(" + al + "deg)", "polygon(0 100%,100% 100%,50% 0)"));
    }
    return g;
  }
  function prism(n, r, h, color, x, y, z, extra) {
    var g = grp(x || 0, y || 0, z || 0, extra), a = r * Math.cos(Math.PI / n), bw = 2 * r * Math.sin(Math.PI / n);
    for (var i = 0; i < n; i++) {
      var ang = (360 / n) * i;
      g.appendChild(foot(bw + 0.6, h, shade(color, light(ang)), "rotateY(" + ang + "deg) translateZ(" + a + "px)"));
    }
    var pts = [];
    for (var j = 0; j < n; j++) { var t = (j / n) * 2 * Math.PI; pts.push((50 + 50 * Math.cos(t)).toFixed(1) + "% " + (50 + 50 * Math.sin(t)).toFixed(1) + "%"); }
    g.appendChild(face(2 * r, 2 * r, shade(color, 1.08), "translateY(" + (-h) + "px) rotateX(90deg)").appendChild(document.createTextNode("")) && (function () {
      var c = face(2 * r, 2 * r, shade(color, 1.08), "translateY(" + (-h) + "px) rotateX(90deg)"); c.style.clipPath = "polygon(" + pts.join(",") + ")"; return c; })());
    return g;
  }
  function plane(w, d, color, x, y, z, rotY) { return face(w, d, color, "translate3d(" + x + "px," + (-y) + "px," + z + "px) rotateY(" + (rotY || 0) + "deg) rotateX(90deg)", " two"); }
  function leaf(len, wid, color, angY, droop) {
    var f = el("f two"); f.style.cssText = "width:" + len + "px;height:" + wid + "px;margin:" + (-wid / 2) + "px 0 0 0;background:" + color + ";transform-origin:0 50%;transform:rotateY(" + angY + "deg) rotateZ(" + droop + "deg) rotateX(90deg);clip-path:polygon(0 42%,28% 4%,100% 50%,28% 96%,0 58%)";
    return f;
  }

  // ---------- palette ----------
  var GRASS = "#78C46F", SOIL = "#9A6A40", WATER = "#3FB6C8", ROAD = "#4D5E60", GOLD = "#E8BC45";

  var island = grp(0, 0, 0); world.appendChild(island);
  var bob = grp(0, 0, 0); island.appendChild(bob);

  // floating island: grass slab on an upside-down rock cone
  bob.appendChild(box(640, 34, 640, { top: GRASS, side: SOIL }, 0, 0, 0));
  var under = pyr(4, 453, 250, "#8A5C37", 0, 0, 0, "rotateY(45deg) rotateX(180deg)");
  under.style.transform = "translate3d(0px,0px,0px) translateY(0px) rotateY(45deg) rotateX(180deg)";
  bob.appendChild(under);
  var G = grp(0, 34, 0); bob.appendChild(G);         // everything stands on the grass (y = 34)

  // pond
  G.appendChild(box(260, 3, 176, WATER, -20, 0, 10));
  // ring road + dashes
  var RX = 232, RZ = 205, CX = 0, CZ = 10, N = 64, i;
  for (i = 0; i < N; i++) {
    var t = (i / N) * 2 * Math.PI, x = CX + RX * Math.cos(t), z = CZ + RZ * Math.sin(t);
    var dx = -RX * Math.sin(t), dz = RZ * Math.cos(t), phi = -Math.atan2(dz, dx) / D2R;
    G.appendChild(plane(27, 34, ROAD, x, 1.2, z, phi));
    if (i % 2 === 0) G.appendChild(plane(11, 2.4, "#F2D77E", x, 1.6, z, phi));
  }

  // tea-terrace hill (Munnar)
  var hill = grp(150, 0, -238); hill.className += " hit"; hill.setAttribute("data-go", "munnar");
  [[150, "#5FB162"], [120, "#7CCB70"], [92, "#5FB162"], [64, "#7CCB70"]].forEach(function (s, k) {
    hill.appendChild(box(s[0], 16, s[0], s[1], 0, k * 16, 0));
  });
  hill.appendChild(box(18, 12, 16, "#F2E3BF", 0, 64, 0)); hill.appendChild(pyr(4, 17, 10, "#C99A52", 0, 76, 0, "rotateY(45deg)"));
  G.appendChild(hill);
  // tall mountains behind
  var mt = grp(-170, 0, -248); mt.appendChild(pyr(5, 125, 210, "#6FA3A8", 0, 0, 0)); mt.appendChild(pyr(5, 32, 54, "#F4F7F2", 0, 156, 0)); G.appendChild(mt);
  var mt2 = grp(-60, 0, -290); mt2.appendChild(pyr(5, 80, 130, "#5E9398", 0, 0, 0)); G.appendChild(mt2);

  // palms
  function palm(x, z, lean, hgt) {
    var p = grp(x, 0, z, "rotateY(" + (x * 3 % 360) + "deg)"), t = grp(0, 0, 0, "rotateZ(" + lean + "deg)");
    t.appendChild(prism(6, 6, hgt, "#8B5A33", 0, 0, 0));
    var top = grp(0, hgt, 0);
    for (var k = 0; k < 7; k++) top.appendChild(leaf(74 + (k % 2) * 14, 26, k % 2 ? "#2F9D55" : "#3DB468", k * 51.4, 22 + (k % 3) * 7));
    [0, 120, 240].forEach(function (a) { top.appendChild(box(6, 6, 6, "#5B3A1E", 6 * Math.cos(a * D2R), -3, 6 * Math.sin(a * D2R))); });
    t.appendChild(top); p.appendChild(t); G.appendChild(p);
  }
  palm(285, 70, -7, 104); palm(300, -25, 5, 92); palm(-285, 70, 6, 100); palm(-270, 175, -5, 88); palm(255, 175, 4, 96);

  // lighthouse (Kovalam)
  var lh = grp(190, 0, 262); lh.className += " hit"; lh.setAttribute("data-go", "kovalam");
  lh.appendChild(prism(8, 19, 30, "#F6F3EA", 0, 0, 0)); lh.appendChild(prism(8, 16.5, 24, "#D9483B", 0, 30, 0));
  lh.appendChild(prism(8, 14.5, 24, "#F6F3EA", 0, 54, 0)); lh.appendChild(prism(8, 12.5, 22, "#D9483B", 0, 78, 0));
  lh.appendChild(box(36, 4, 36, "#4A4F54", 0, 100, 0)); lh.appendChild(prism(8, 9, 14, "#FFE9A0", 0, 104, 0));
  lh.appendChild(pyr(8, 12, 13, "#D9483B", 0, 118, 0));
  var beam = grp(0, 111, 0); var bm = face(120, 16, "linear-gradient(90deg,rgba(255,240,170,.9),rgba(255,240,170,0))", "translateX(60px) rotateX(90deg)", " two"); beam.appendChild(bm); lh.appendChild(beam);
  G.appendChild(lh);

  // houseboat (Alleppey)
  var hb = grp(-20, 3, 10); hb.className += " hit"; hb.setAttribute("data-go", "alleppey");
  var hbIn = grp(0, 0, 0); hb.appendChild(hbIn);
  hbIn.appendChild(box(120, 12, 40, "#5A3A24", 0, 0, 0));
  hbIn.appendChild(box(98, 15, 32, { top: "#F1E3C2", side: "#F1E3C2" }, 0, 12, 0));
  [-30, -10, 10, 30].forEach(function (wx) { hbIn.appendChild(box(9, 7, 1.5, "#FFD97A", wx, 17, 16.6)); hbIn.appendChild(box(9, 7, 1.5, "#FFD97A", wx, 17, -16.6)); });
  // thatched roof: two slopes and two gables
  var roof = grp(0, 27, 0), rw = 106, rd = 40, rh = 20, sl = Math.sqrt(rh * rh + (rd / 2) * (rd / 2)), ra = Math.atan2(rd / 2, rh) / D2R;
  roof.appendChild(foot(rw, sl, shade("#C99A52", 1), "translateZ(" + rd / 2 + "px) rotateX(" + ra + "deg)", null, " two"));
  roof.appendChild(foot(rw, sl, shade("#B8873F", 1), "rotateY(180deg) translateZ(" + rd / 2 + "px) rotateX(" + ra + "deg)", null, " two"));
  [-1, 1].forEach(function (sx) { roof.appendChild(foot(rd, rh, shade("#A87636", 1), "translateX(" + sx * rw / 2 + "px) rotateY(" + sx * 90 + "deg)", "polygon(0 100%,100% 100%,50% 0)", " two")); });
  hbIn.appendChild(roof); G.appendChild(hb);

  // Chinese fishing net (Kochi), hanging over the island's edge
  var net = grp(-190, 0, 306, "rotateY(90deg)"); net.className += " hit"; net.setAttribute("data-go", "kochi");
  net.appendChild(box(70, 6, 46, "#8B5A33", 0, 0, 0));
  net.appendChild(box(5, 78, 5, "#7A4A28", -14, 6, 10, "rotateZ(-10deg)")); net.appendChild(box(5, 78, 5, "#7A4A28", -14, 6, -10, "rotateZ(-10deg)"));
  var arm = grp(-26, 80, 0, "rotateZ(24deg)"); arm.appendChild(box(120, 4, 4, "#6B4020", 55, 0, 0)); net.appendChild(arm);
  var netg = grp(80, 18, 0); var nf = face(58, 58, "repeating-linear-gradient(0deg,rgba(40,30,20,.75) 0 2px,transparent 2px 8px),repeating-linear-gradient(90deg,rgba(40,30,20,.75) 0 2px,transparent 2px 8px),rgba(230,220,190,.25)", "rotateX(90deg)", " two");
  netg.appendChild(nf); net.appendChild(netg); G.appendChild(net);

  // the taxi
  var car = grp(0, 1, 0); car.className += " hit"; car.setAttribute("data-go", "book");
  var cb = grp(0, 0, 0, "scale3d(1.5,1.5,1.5)"); car.appendChild(cb);
  cb.appendChild(box(46, 9, 22, { top: GOLD, side: GOLD }, 0, 3, 0)); cb.appendChild(box(22, 9, 18, { top: "#E8BC45", side: "#2C4F5E" }, -3, 12, 0));
  [[-14, 11], [14, 11], [-14, -11], [14, -11]].forEach(function (w) { cb.appendChild(box(8, 8, 4, "#1F2528", w[0], 0, w[1])); });
  cb.appendChild(box(2, 3, 5, "#FFF3B0", 23.5, 8, 6)); cb.appendChild(box(2, 3, 5, "#FFF3B0", 23.5, 8, -6));
  G.appendChild(car);

  // sun (crossed glowing discs) and clouds
  var sun = grp(250, 340, -150); var sunSpin = grp(0, 0, 0); sun.appendChild(sunSpin);
  var orb = "radial-gradient(circle,#FFFDF0 0,#FFE9A0 42%,rgba(255,214,110,.55) 62%,rgba(255,214,110,0) 72%)";
  [0, 60, 120].forEach(function (a) { sunSpin.appendChild(face(190, 190, orb, "rotateY(" + a + "deg)", " two").cloneNode(true)); });
  sunSpin.appendChild(face(190, 190, orb, "rotateX(90deg)", " two"));
  world.appendChild(sun);
  var clouds = [];
  [[-300, 300, -80, 1], [200, 380, 160, .8], [-60, 430, -200, 1.15]].forEach(function (c) {
    var cg = grp(c[0], c[1], c[2], "scale3d(" + c[3] + "," + c[3] + "," + c[3] + ")");
    [[0, 0, 0, 90, 22, 46], [-38, -2, 8, 56, 18, 38], [40, -3, -6, 60, 20, 40], [4, 14, 0, 50, 18, 34]].forEach(function (p) { cg.appendChild(box(p[3], p[4], p[5], "#FFFFFF", p[0], p[1], p[2])); });
    world.appendChild(cg); clouds.push({ g: cg, x: c[0], y: c[1], z: c[2], s: c[3], v: 6 + Math.random() * 6 });
  });

  // ---------- motion ----------
  var reduce = prefersReducedMotion, angle = -32, tilt = -30, tAng = angle, tTilt = tilt, mx = 0, my = 0;
  var dragging = false, moved = 0, lastX = 0, lastInteract = -99999, visible = true, carT = 0.15, scale = 1;
  function fit() { var w = root.clientWidth, h = root.clientHeight; scale = Math.min(w / 880, h / 560) * 1.02; }
  fit(); window.addEventListener("resize", fit);
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(root);

  root.addEventListener("pointermove", function (e) {
    var r = root.getBoundingClientRect(); mx = (e.clientX - r.left) / r.width - 0.5; my = (e.clientY - r.top) / r.height - 0.5;
    if (dragging) { var dx = e.clientX - lastX; lastX = e.clientX; moved += Math.abs(dx); tAng += dx * 0.45; angle += (tAng - angle) * 0.0; lastInteract = performance.now(); }
  });
  root.addEventListener("pointerdown", function (e) { dragging = true; moved = 0; lastX = e.clientX; });
  window.addEventListener("pointerup", function () { dragging = false; });
  root.addEventListener("click", function (e) {
    if (moved > 6) return;
    var hit = e.target.closest && e.target.closest("[data-go]"); if (!hit) return;
    var go = hit.getAttribute("data-go");
    if (go === "book") { var tab = document.querySelector('.tab[data-tab="transfer"]'); if (tab) tab.click(); var b = document.getElementById("book"); if (b) b.scrollIntoView({ behavior: "smooth", block: "start" }); }
    else if (typeof openDest === "function") openDest(go, hit);
  });

  function carPos(t) {
    var a = t * 2 * Math.PI, x = CX + RX * Math.cos(a), z = CZ + RZ * Math.sin(a);
    var dx = -RX * Math.sin(a), dz = RZ * Math.cos(a);
    car.style.transform = "translate3d(" + x.toFixed(1) + "px," + (-35) + "px," + z.toFixed(1) + "px) rotateY(" + (-Math.atan2(dz, dx) / D2R).toFixed(1) + "deg)";
  }
  carPos(carT);

  var last = 0;
  function frame(ts) {
    var dt = last ? Math.min(ts - last, 50) : 16; last = ts;
    if (visible && !document.hidden) {
      if (!reduce) {
        if (!dragging && ts - lastInteract > 2200) tAng += dt * 0.006;        // slow turntable
        carT = (carT + dt / 24000) % 1; carPos(carT);
        bob.style.transform = "translateY(" + (Math.sin(ts / 1100) * 7).toFixed(2) + "px)";
        hbIn.style.transform = "translateY(" + (Math.sin(ts / 700) * 1.6).toFixed(2) + "px)";
        sunSpin.style.transform = "rotateY(" + ((ts / 40) % 360).toFixed(1) + "deg)";
        beam.style.transform = "rotateY(" + ((ts / 9) % 360).toFixed(1) + "deg)";
        netg.style.transform = "translate3d(80px," + (-18 + Math.sin(ts / 900) * 8).toFixed(1) + "px,0px)";
        clouds.forEach(function (c) { c.x += dt * c.v / 1000; if (c.x > 420) c.x = -420; c.g.style.transform = "translate3d(" + c.x.toFixed(1) + "px," + (-c.y) + "px," + c.z + "px) scale3d(" + c.s + "," + c.s + "," + c.s + ")"; });
        tTilt = -30 + my * -8;
      }
      angle += (tAng - angle) * 0.08; tilt += (tTilt - tilt) * 0.06;
      world.style.transform = "scale(" + scale.toFixed(3) + ") rotateX(" + tilt.toFixed(2) + "deg) rotateY(" + (angle + (reduce ? 0 : mx * 10)).toFixed(2) + "deg)";
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();

// ============================================================
// Real-time day and night for the hero: the sun crosses the sky, sets,
// the moon and stars come out, then the sun rises again, all following
// the visitor's actual local time of day.
// ============================================================
(function () {
  var svg = document.querySelector(".hero-scene svg");
  if (!svg) return;
  var $ = function (id) { return document.getElementById(id); };
  var sk = [$("sk0"), $("sk1"), $("sk2")], wt = [$("wt0"), $("wt1")];
  var heroEl = document.querySelector(".hero");
  var sun = $("layer-sun"), glow = $("sun-glow"), moon = $("moon"), stars = $("stars"), refl = $("reflect"), lights = $("boat-lights");

  var DAY_SECONDS = 150;               // only used by the ?demo preview
  // hour, sky top, sky middle, sky bottom, water top, water bottom, star opacity
  var KEYS = [
    [0,    "#02060F", "#071423", "#040E0E", "#061A19", "#030C0D", 1],
    [4.3,  "#040B1A", "#0C2236", "#061A18", "#082422", "#04100F", 1],
    [5.7,  "#2C3A6E", "#B5708A", "#0B3B36", "#123F43", "#082622", .4],
    [6.5,  "#F2B889", "#FBD9A0", "#0B3B36", "#1B5B55", "#0A302C", .05],
    [8,    "#7DBBCB", "#F2DDA8", "#0B3B36", "#1F6B63", "#0B3631", 0],
    [12,   "#4F9DB5", "#E5D6A0", "#0E4A43", "#2A7C72", "#0E3F3A", 0],
    [15.5, "#F4E3B2", "#E7B06B", "#0B3B36", "#0F433D", "#082622", 0],
    [17.4, "#F0B36A", "#E8785A", "#0B3B36", "#123F3A", "#082622", 0],
    [18.3, "#5A4E8E", "#E0705F", "#0B3B36", "#0F3A38", "#071F1D", .25],
    [19.2, "#1B2452", "#6A3F6C", "#0A312E", "#0B302D", "#061D1B", .7],
    [19.9, "#050C20", "#0F2540", "#061B19", "#072622", "#040F10", .95],
    [21,   "#02060F", "#071423", "#040E0E", "#061A19", "#030C0D", 1],
    [24,   "#02060F", "#071423", "#040E0E", "#061A19", "#030C0D", 1]
  ];
  function hex(h) { var n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; }
  function mix(a, b, t) {
    var x = hex(a), y = hex(b), r = [];
    for (var i = 0; i < 3; i++) r.push(Math.round(x[i] + (y[i] - x[i]) * t));
    return "rgb(" + r.join(",") + ")";
  }
  function sample(h) {
    var i = 0;
    while (i < KEYS.length - 2 && h >= KEYS[i + 1][0]) i++;
    var a = KEYS[i], b = KEYS[i + 1], t = (h - a[0]) / (b[0] - a[0]);
    return {
      t: [mix(a[1], b[1], t), mix(a[2], b[2], t), mix(a[3], b[3], t)],
      w: [mix(a[4], b[4], t), mix(a[5], b[5], t)],
      s: a[6] + (b[6] - a[6]) * t
    };
  }
  var clamp = function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); };

  // position of a body that crosses the sky between two hours: left -> right along an arc
  function arc(h, rise, set, top) {
    var t = (h - rise) / (set - rise);
    if (t < -0.09 || t > 1.09) return null;
    var alt = Math.sin(Math.PI * t);
    return { x: 420 + t * 710, y: 426 - top * alt, alt: alt, t: t };
  }

  function render(h) {
    var c = sample(h);
    sk.forEach(function (s, i) { s.setAttribute("stop-color", c.t[i]); });
    wt.forEach(function (s, i) { s.setAttribute("stop-color", c.w[i]); });
    stars.setAttribute("opacity", c.s.toFixed(3));
    if (heroEl) heroEl.style.setProperty("--day", (1 - clamp(c.s * 1.2, 0, 1)).toFixed(2));   // daylight: darkens the area behind the headline

    // sun: rises at 6, sets at 18
    var s = arc(h, 6, 18, 310), vis = 0;
    if (s) {
      var low = 1 - clamp(s.alt * 2.2, 0, 1);                     // 1 near the horizon, 0 high up
      var col = mix("#FFF8E0", "#FF9A55", Math.pow(low, 0.8));
      sun.setAttribute("cx", s.x.toFixed(1)); sun.setAttribute("cy", s.y.toFixed(1));
      sun.setAttribute("r", (70 + low * 18).toFixed(1)); sun.setAttribute("fill", col);
      glow.setAttribute("cx", s.x.toFixed(1)); glow.setAttribute("cy", s.y.toFixed(1));
      glow.setAttribute("r", (230 + low * 70).toFixed(0));
      vis = clamp(s.alt * 5 + 0.35, 0, 1);
      sun.setAttribute("opacity", (0.9 * vis).toFixed(2)); glow.setAttribute("opacity", (0.65 * vis).toFixed(2));
    } else { sun.setAttribute("opacity", 0); glow.setAttribute("opacity", 0); }

    // moon: rises at 18, sets at 30 (06:00 next day)
    var mh = h < 12 ? h + 24 : h, m = arc(mh, 18, 30, 270), mvis = 0;
    if (m) {
      mvis = clamp(m.alt * 5 + 0.2, 0, 1) * clamp((c.s - 0.1) * 3, 0, 1);
      moon.setAttribute("transform", "translate(" + m.x.toFixed(1) + " " + m.y.toFixed(1) + ")");
      moon.setAttribute("opacity", mvis.toFixed(2));
    } else moon.setAttribute("opacity", 0);

    // reflection on the water under whichever body is up
    var body = vis > mvis ? s : m, bv = Math.max(vis * 0.55, mvis * 0.5);
    if (body && bv > 0.02) {
      refl.setAttribute("transform", "translate(" + body.x.toFixed(1) + " 0)");
      refl.setAttribute("fill", vis > mvis ? "#FFD79A" : "#DDE8FF");
      refl.setAttribute("opacity", (bv * clamp(body.alt * 4, 0, 1)).toFixed(2));
    } else refl.setAttribute("opacity", 0);

    // houseboat lights come on at dusk and go off in the morning
    lights.setAttribute("opacity", clamp((c.s - 0.1) * 1.6, 0, 1).toFixed(2));
  }

  // Real time: the scene always shows the visitor's actual local time of day, and
  // moves with the clock (it re-checks every 15 seconds, so dusk really does fall).
  //   ?hour=21.5  -> freeze the scene at a chosen hour (for previewing)
  //   ?demo       -> run a fast 150-second day/night cycle (for previewing)
  function realHour() { var d = new Date(); return d.getHours() + d.getMinutes() / 60 + d.getSeconds() / 3600; }
  var qh = /[?&]hour=([\d.]+)/.exec(location.search);
  var demo = /[?&]demo\b/.test(location.search);

  if (qh) { render(parseFloat(qh[1]) % 24); return; }
  render(realHour());
  if (!demo) {
    setInterval(function () { if (!document.hidden) render(realHour()); }, 15000);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) render(realHour()); });
    return;
  }
  if (prefersReducedMotion) return;
  var visible = true, t0 = performance.now(), start = realHour();
  if ("IntersectionObserver" in window) new IntersectionObserver(function (e) { visible = e[0].isIntersecting; }).observe(svg);
  (function loop(ts) {
    if (visible && !document.hidden) render((start + ((ts - t0) / 1000) * (24 / DAY_SECONDS)) % 24);
    requestAnimationFrame(loop);
  })(t0);
})();
