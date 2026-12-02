/* CampusConnect — front-end application (no backend, no login; data stays in the browser). */
"use strict";
(function () {
  const { icon: ic, hydrate } = window.CCIcons;
  const DEPTS = window.CC_DEPARTMENTS;

  /* ---------- helpers ---------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const esc = (v) => String(v == null ? "" : v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  /* Lower-case, drop punctuation, collapse spaces — used for every search comparison. */
  const norm = (v) => String(v == null ? "" : v).toLowerCase().replace(/[.,()·&/\-–]/g, " ").replace(/\s+/g, " ").trim();
  const TITLE_RE = /^(dr|prof|mrs|mr|ms|smt|sri|env)\.?\s+/i;
  function initials(name) {
    let n = String(name).trim();
    while (TITLE_RE.test(n)) n = n.replace(TITLE_RE, "");
    return n.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase() || "?";
  }
  const store = {
    get(key) { try { return localStorage.getItem(key); } catch (e) { return null; } },
    set(key, val) { try { localStorage.setItem(key, val); return true; } catch (e) { return false; } }
  };

  /* ---------- floor plans (from uploaded Ground, 1st, 2nd Floor & EEE Layout diagrams) ---------- */
  const FLOOR_PLANS = {
    "main-ground": {
      title: "Main Building · Ground Floor",
      img: "assets/floors/main-ground-floor.png",
      alt: "Main Building Ground Floor plan showing Principal, Chairman, Director Room, Exam Section, Office Room, Help Desk, Reception, Placement and Training, CSE Seminar Hall, IPCC Lab, and LH 01 to LH 13",
      highlights: "Principal · Chairman · Director Room · Exam Section · Office Room · Help Desk · Reception · Placement & Training · CSE Seminar Hall · IPCC Lab · LH 01–13"
    },
    "main-first": {
      title: "Main Building · 1st Floor",
      img: "assets/floors/main-1st-floor.png",
      alt: "Main Building 1st Floor plan showing Physics Lab, Chemistry Lab, Chemistry Department, Maths Department, HOD Chamber, Staff Rooms, Electronics Lab, Design Lab, DEC Lab, IT Department Lab, Electronic Circuit Lab, Micro-Processor Lab, and LH 103 to LH 109",
      highlights: "HOD Chamber · Staff Rooms · Maths Dept · Chemistry Dept & Lab · Physics Lab · Electronics Lab · Design Lab · DEC Lab · IT Dept Lab · Electronic Circuit Lab · Micro-Processor Lab · LH 103–109"
    },
    "main-second": {
      title: "Main Building · 2nd Floor",
      img: "assets/floors/main-2nd-floor.png",
      alt: "Main Building 2nd Floor plan showing Auditorium, Lobby, ISE Department, ISE Lab, Staff Rooms, ECE Seminar Hall, Communication Lab, Microwave and OFC Lab, Logic Design Lab, and LH 201 to LH 214",
      highlights: "Auditorium · ISE Department & Staff · ISE Lab · ECE Seminar Hall · Communication Lab · Microwave & OFC Lab · Logic Design Lab · LH 201–214"
    },
    "eee-layout": {
      title: "EEE Block · Layout Plan (Ground & 1st Floor)",
      img: "assets/floors/eee-layout-plan.jpg",
      alt: "EEE Department Ground Floor and First Floor layout plan showing HOD Chamber, Staff Rooms, Electrical Machines Lab, Electronics Lab, Power Electronics Lab, Relay and H.V. Lab, Microcontroller Lab, Basic Electrical Engineering Lab / Project Lab, Material Class Room, and Class Rooms 1 to 4",
      highlights: "Ground Floor: HOD Chamber · Staff Rooms · Electrical Machines Lab · Electronics Lab · Power Electronics Lab · Relay & H.V. Lab · Microcontroller Lab · Basic Electrical Engg / Project Lab · 1st Floor: Class Rooms 1–4"
    }
  };

  function renderFloorPlans(keys, headingText, floorNotes) {
    const uniq = Array.from(new Set(keys)).filter((k) => FLOOR_PLANS[k]);
    if (!uniq.length) return "";
    return `${headingText ? `<h2 class="list-title">${esc(headingText)}</h2>` : ""}
      <div class="floor-plan-grid">
        ${uniq.map((k) => {
          const fp = FLOOR_PLANS[k];
          const noteText = floorNotes && floorNotes[k] ? floorNotes[k] : fp.highlights;
          return `<button type="button" class="floor-plan-card" data-action="open-floor" data-floor="${esc(k)}">
            <span class="floor-plan-thumb"><img src="${esc(fp.img)}" alt="${esc(fp.alt)}" loading="lazy"></span>
            <span class="floor-plan-meta">
              <span class="floor-plan-head"><strong>${esc(fp.title)}</strong><span class="floor-plan-badge">Tap to zoom</span></span>
              <small>${esc(noteText)}</small>
            </span>
          </button>`;
        }).join("")}
      </div>`;
  }

  /* ---------- faculty data (built once from data.js) ---------- */
  const DEPT_ALIASES = {
    faculty: "cse computer science engineering", aiml: "aiml ai ml artificial intelligence machine learning",
    cseCyber: "cyber security cse", cseData: "data science ds cse", ise: "ise information science engineering",
    ece: "ece electronics communication engineering", eee: "eee electrical electronics engineering",
    mechanical: "mech mechanical engineering", civil: "civil engineering", maths: "maths mathematics math", physics: "physics"
  };
  const deptByKey = {};
  DEPTS.forEach((d) => { deptByKey[d.key] = d; });

  /* One record per person; a person listed in two departments gets two roles (no duplicate results). */
  const people = [];
  const personByName = {};
  DEPTS.forEach((d) => {
    d.items.forEach(([name, desc]) => {
      const parts = desc.split(" · ");
      const role = { dept: d.key, designation: parts[0], qual: parts.slice(1).join(" · ") };
      const k = norm(name);
      if (personByName[k]) {
        const p = personByName[k];
        if (!p.roles.some((r) => r.dept === role.dept)) p.roles.push(role);
      } else {
        const p = { id: people.length, name, roles: [role] };
        personByName[k] = p;
        people.push(p);
      }
    });
  });
  const personHref = (p) => "#/person/" + p.id;
  const deptHref = (k) => "#/dept/" + k;
  const deptCount = (d) => d.items.length;

  /* Map each faculty role (department + profession/designation) to verified floor plan rooms and photos. */
  function getRoleLocation(r) {
    const des = r.designation || "";
    const isPrincipal = /principal/i.test(des) && !/vice/i.test(des);
    const isHod = /\b(hod|head)\b/i.test(des);
    const isExamDean = /examination/i.test(des);
    const isPlacement = /placement/i.test(des);
    const isFirstYear = /first\s*year/i.test(des);
    const isLabStaff = /foreman|instructor/i.test(des);
    const isSupport = /mechanic|helper|electrician|attender|peon/i.test(des);

    const locs = [];
    const floors = [];
    const floorNotes = {};
    const add = (label, floorKeys) => {
      if (label && !locs.includes(label)) locs.push(label);
      floorKeys.forEach((fk) => {
        if (!floors.includes(fk)) floors.push(fk);
        if (label) {
          floorNotes[fk] = floorNotes[fk] ? (floorNotes[fk].includes(label) ? floorNotes[fk] : floorNotes[fk] + " · " + label) : label;
        }
      });
    };

    if (isPrincipal) add("Principal Room · Main Building, Ground Floor", ["main-ground"]);
    if (isExamDean) add("Exam Section · Main Building, Ground Floor", ["main-ground"]);
    if (isPlacement) add("Placement and Training · Main Building, Ground Floor", ["main-ground"]);
    if (isFirstYear) add("First Year Wing · Main Building, 1st Floor", ["main-first"]);

    switch (r.dept) {
      case "eee":
        if (isHod) add("HOD Chamber · EEE Block, Ground Floor", ["eee-layout"]);
        else if (isLabStaff) add("EEE Laboratories (Electrical Machines, Electronics, Power Electronics, Relay & H.V., Microcontroller & Basic Electrical Labs) · EEE Block, Ground Floor", ["eee-layout"]);
        else if (isSupport) add("EEE Block Facilities & Laboratories · Ground Floor", ["eee-layout"]);
        else add("Staff Room (Ground Floor) & Class Rooms 1–4 (1st Floor) · EEE Block", ["eee-layout"]);
        break;
      case "ise":
        if (isHod) add("ISE Department · Main Building, 2nd Floor", ["main-second"]);
        else if (isLabStaff || isSupport) add("ISE Lab (2nd Floor) & IT Department Lab (1st Floor) · Main Building", ["main-second", "main-first"]);
        else add("ISE Department, Staff Room & LH 206–214 · Main Building, 2nd Floor", ["main-second"]);
        break;
      case "ece":
        if (isHod) add("HOD Chamber · Main Building, 1st Floor", ["main-first"]);
        else if (isLabStaff || isSupport) add("ECE Laboratories (1st & 2nd Floor) · Main Building", ["main-first", "main-second"]);
        else add("Staff Room & ECE Labs (1st Floor) / ECE Seminar Hall & Labs (2nd Floor) · Main Building", ["main-first", "main-second"]);
        break;
      case "maths":
        add("Maths Department · Main Building, 1st Floor", ["main-first"]);
        break;
      case "physics":
        if (isLabStaff || isSupport) add("Physics Lab · Main Building, 1st Floor", ["main-first"]);
        else add("Physics Lab & First Year Wing · Main Building, 1st Floor", ["main-first"]);
        break;
      case "faculty":
        add("CSE Block (Campus Map) · Main Building Ground Floor houses CSE Seminar Hall & IPCC Lab", ["main-ground"]);
        break;
      case "cseCyber":
      case "cseData":
        add("CSE Department area · Main Building / CSE Block", ["main-ground"]);
        break;
      default:
        break;
    }

    return {
      text: locs.length ? locs.join(" · ") : "Not yet available (see department block on Campus Map)",
      floors,
      floorNotes
    };
  }

  /* ---------- offices ---------- */
  const OFFICES = [
    { id: "principal", name: "Principal Office", icon: "landmark", loc: "Main Building · Ground Floor (Right Wing, Principal Room)", place: "main", floors: ["main-ground"], verified: true, words: "principal head of institution",
      about: "The office of the Principal of RYMEC, located in the right front wing of the Main Building Ground Floor next to the Chairman's room.", people: (p) => p.roles.some((r) => /principal/i.test(r.designation) && !/vice/i.test(r.designation)), peopleTitle: "Principal (from the faculty lists)" },
    { id: "vice-principal", name: "Vice Principal Office", icon: "user-round-check", loc: "Location not yet verified — enquire at Reception / Office Room (Main Building Ground Floor)", words: "vice principal vp",
      about: "The office of the Vice Principal of RYMEC.", people: (p) => p.roles.some((r) => /vice\s*principal/i.test(r.designation)), peopleTitle: "Vice Principal (from the faculty lists)" },
    { id: "college-office", name: "College Office", icon: "briefcase-business", loc: "Main Building · Ground Floor (Office Room, right of lobby)", place: "main", floors: ["main-ground"], verified: true, words: "college office administrative administration office staff",
      about: "The college administrative Office Room on the Ground Floor of the Main Building, right next to the Help Desk.", },
    { id: "reception", name: "Reception / Enquiry Desk", icon: "concierge-bell", loc: "Main Building · Ground Floor (Reception & Help Desk at main lobby)", place: "main", floors: ["main-ground"], verified: true, words: "reception front desk enquiry help information",
      about: "Reception (left of main entrance) and Help Desk (right of main entrance) on the Ground Floor of the Main Building." },
    { id: "admissions", name: "Admissions Office", icon: "clipboard-check", loc: "Enquire at Reception / Office Room (Main Building Ground Floor)", place: "main", floors: ["main-ground"], words: "admission admissions enrolment enrollment",
      about: "The admissions office handles admission enquiries. Ask at Reception or the Office Room on the Main Building Ground Floor to confirm the exact counter." },
    { id: "accounts", name: "Accounts Section", icon: "wallet", loc: "Enquire at Office Room / Reception (Main Building Ground Floor)", place: "main", floors: ["main-ground"], words: "accounts fees fee payment scholarship finance",
      about: "The accounts section handles fee-related matters. Ask at the Office Room or Reception on the Main Building Ground Floor to confirm the exact counter." },
    { id: "examination", name: "Examination Section", icon: "file-check", loc: "Main Building · Ground Floor (Exam Section, below Director Room)", place: "main", floors: ["main-ground"], verified: true, words: "exam examination section results certificates",
      about: "The Examination Section is located on the Ground Floor of the Main Building, directly below the Director Room near the Office Room.", people: (p) => p.roles.some((r) => /examination/i.test(r.designation)), peopleTitle: "Dean (Examination) (from the faculty lists)" },
    { id: "hod", name: "HOD Office", icon: "graduation-cap", loc: "Located within each department (Main Building 1st/2nd Floor & EEE Block Ground Floor)", floors: ["main-first", "main-second", "eee-layout"], verified: true, words: "hod head of department office",
      about: "Each department has its own Head of Department chamber (e.g., HOD Chamber on Main Building 1st Floor, ISE Department on 2nd Floor, and EEE HOD Chamber on EEE Block Ground Floor).", people: (p) => p.roles.some((r) => /\b(hod|head)\b/i.test(r.designation)), peopleTitle: "Heads of Department (from the faculty lists)" }
  ];
  const officeById = {};
  OFFICES.forEach((o) => { officeById[o.id] = o; });

  /* ---------- laboratories (verified entries from floor plans) ---------- */
  const LAB_DEPTS = [
    { key: "cse", label: "CSE", icon: "monitor" }, { key: "ise", label: "ISE", icon: "network" },
    { key: "ece", label: "ECE", icon: "cpu" }, { key: "aiml", label: "AIML", icon: "brain-circuit" },
    { key: "eee", label: "EEE", icon: "zap" }, { key: "physics", label: "Physics", icon: "atom" },
    { key: "chemistry", label: "Chemistry", icon: "flask-conical" }
  ];
  const LABS = [
    { dept: "cse", name: "IPCC Lab", loc: "Main Building · Ground Floor (left front wing)", floor: "main-ground" },
    { dept: "cse", name: "CSE Computer Laboratory", loc: "CSE Block · room and floor not yet verified" },
    { dept: "ise", name: "ISE Lab", loc: "Main Building · 2nd Floor (right of Auditorium)", floor: "main-second" },
    { dept: "ise", name: "IT Department Lab", loc: "Main Building · 1st Floor (right front wing)", floor: "main-first" },
    { dept: "ece", name: "Electronics Lab", loc: "Main Building · 1st Floor (left front wing)", floor: "main-first" },
    { dept: "ece", name: "Design Lab", loc: "Main Building · 1st Floor (left front wing)", floor: "main-first" },
    { dept: "ece", name: "DEC Lab", loc: "Main Building · 1st Floor (left of Lobby)", floor: "main-first" },
    { dept: "ece", name: "Electronic Circuit Lab", loc: "Main Building · 1st Floor (right of Lobby)", floor: "main-first" },
    { dept: "ece", name: "Micro-Processor Lab", loc: "Main Building · 1st Floor (right front wing)", floor: "main-first" },
    { dept: "ece", name: "Communication Lab", loc: "Main Building · 2nd Floor (left wing)", floor: "main-second" },
    { dept: "ece", name: "Microwave and OFC Lab", loc: "Main Building · 2nd Floor (left front wing)", floor: "main-second" },
    { dept: "ece", name: "Logic Design Lab", loc: "Main Building · 2nd Floor (left of Auditorium)", floor: "main-second" },
    { dept: "eee", name: "Electrical Machines Lab", loc: "EEE Block · Ground Floor (Main Corridor, north side)", floor: "eee-layout" },
    { dept: "eee", name: "Electronics Lab", loc: "EEE Block · Ground Floor (Main Corridor, south side)", floor: "eee-layout" },
    { dept: "eee", name: "Power Electronics Lab", loc: "EEE Block · Ground Floor (next to HOD Chamber)", floor: "eee-layout" },
    { dept: "eee", name: "Relay & H.V. Lab", loc: "EEE Block · Ground Floor (next to HOD Chamber)", floor: "eee-layout" },
    { dept: "eee", name: "Microcontroller Lab", loc: "EEE Block · Ground Floor (east wing, north side)", floor: "eee-layout" },
    { dept: "eee", name: "Basic Electrical Engineering Lab / Project Lab", loc: "EEE Block · Ground Floor (east wing, south side)", floor: "eee-layout" },
    { dept: "physics", name: "Physics Lab", loc: "Main Building · 1st Floor (left wing)", floor: "main-first" },
    { dept: "chemistry", name: "Chemistry Lab", loc: "Main Building · 1st Floor (left wing)", floor: "main-first" }
  ];
  const labsFor = (k) => LABS.filter((l) => l.dept === k);

  /* ---------- campus map (positions and names preserved from the original project) ---------- */
  const PLACES = [
    { id: "main", name: "Main Building", x: 51.6, y: 37.5, icon: "landmark", summary: "Administrative and academic building",
      sections: [["Principal's Office", "#/office/principal"], ["Office Staff", "#/office/college-office"], ["Reception / Help Desk", "#/office/reception"], ["Examination Section", "#/office/examination"], ["Departments", "#/departments"], ["Laboratories", "#/labs"]] },
    { id: "cse", name: "CSE Block", x: 60.5, y: 86.2, icon: "monitor", summary: "Computer Science department building",
      sections: [["CSE Faculty", "#/dept/faculty"], ["CSE Laboratories", "#/labs/cse"], ["Department Office", null], ["Classrooms", null]] },
    { id: "mechanical", name: "Mechanical Block", label: "Mech Block", x: 25.2, y: 30.8, icon: "settings", summary: "Mechanical department building",
      sections: [["Faculty", "#/dept/mechanical"], ["Laboratories", null], ["Department Office", null], ["Classrooms", null]] },
    { id: "electrical", name: "EEE Block", x: 34.6, y: 76.0, icon: "zap", summary: "Electrical department building",
      sections: [["Faculty", "#/dept/eee"], ["Laboratories", "#/labs/eee"], ["HOD Chamber & Staff Rooms", "#/office/hod"], ["Classrooms (1st Floor)", null]] },
    { id: "civil", name: "Civil Block", x: 31.4, y: 86.0, icon: "drafting-compass", summary: "Civil department building",
      sections: [["Faculty", "#/dept/civil"], ["Laboratories", null], ["Department Office", null], ["Classrooms", null]] },
    { id: "library", name: "Central Library", label: "Library", x: 24.2, y: 46.8, icon: "book-open", summary: "Central library", sections: [["Library Staff", null], ["Reading Areas", null], ["Library Services", null]] },
    { id: "canteen", name: "Canteen & Bank", label: "Canteen", x: 30.0, y: 61.5, icon: "utensils", summary: "Student services area", sections: [["Canteen", null], ["Bank", null]] },
    { id: "girls-hall", name: "Girls Waiting Hall", label: "Waiting Hall", x: 71.5, y: 56.0, icon: "users", summary: "Student waiting facility", sections: [["Facility Information", null]] },
    { id: "playground", name: "Playground", x: 19.0, y: 15.5, icon: "trophy", summary: "Sports and recreation area", sections: [["Sports Facilities", null]] },
    { id: "garden", name: "Garden", x: 51.0, y: 59.5, icon: "trees", summary: "Central campus garden", sections: [["Campus Facility", null]] },
    { id: "parking", name: "Parking Area", label: "Parking", x: 46.0, y: 7.8, icon: "car", summary: "Campus parking", sections: [["Parking Information", null]] },
    { id: "back-gate", name: "Back Gate", x: 59.8, y: 8.0, icon: "door-open", summary: "Campus entrance", sections: [["Gate Information", null]] },
    { id: "front-gate", name: "Main Gate", x: 51.5, y: 74.8, icon: "door-open", summary: "Main campus entrance", sections: [["Gate Information", null]] },
    { id: "cafeteria", name: "Cafeteria & Parking", label: "Cafeteria", x: 69.5, y: 75.0, icon: "coffee", summary: "Campus parking and cafeteria area", side: "top", sections: [["Cafeteria", null], ["Parking", null]] },
    { id: "temple", name: "Ganesh Temple", label: "Temple", x: 82.0, y: 76.5, icon: "landmark", summary: "Campus temple", sections: [["Location Information", null]] }
  ];
  const placeById = {};
  PLACES.forEach((p, i) => { p.n = i + 1; placeById[p.id] = p; });
  let mapZoom = false;
  let mapLabels = window.innerWidth >= 680;

  /* ---------- search index ---------- */
  const SEARCH = [];
  const TYPE_RANK = { Office: 0, Department: 1, Laboratory: 2, Location: 3, Faculty: 4 };
  function addSearch(type, name, sub, href, iconName, words) {
    SEARCH.push({ type, name, sub, href, icon: iconName, nName: norm(name), hay: norm([name, sub, type, words].join(" ")) });
  }
  OFFICES.forEach((o) => addSearch("Office", o.name, o.loc, "#/office/" + o.id, o.icon, o.words));
  DEPTS.forEach((d) => addSearch("Department", d.short === "CSE" ? "CSE Department" : d.short + " Department", deptCount(d) + " faculty and staff listed", deptHref(d.key), d.icon, d.title + " " + DEPT_ALIASES[d.key] + " faculty staff"));
  addSearch("Laboratory", "Laboratory Directory", "Laboratories by department", "#/labs", "flask-conical", "lab labs laboratory laboratories practical");
  LABS.forEach((l) => addSearch("Laboratory", l.name, l.loc, "#/labs/" + l.dept, "monitor", "lab laboratory computer"));
  PLACES.forEach((p) => addSearch("Location", p.name, p.summary, "#/place/" + p.id, p.icon, (p.label || "") + " campus map"));
  people.forEach((p) => {
    const sub = p.roles.map((r) => r.designation + (r.qual ? " · " + r.qual : "") + " · " + deptByKey[r.dept].short).join(" / ");
    addSearch("Faculty", p.name, sub, personHref(p), "user-round", p.roles.map((r) => r.designation + " " + r.qual + " " + deptByKey[r.dept].title + " " + DEPT_ALIASES[r.dept]).join(" "));
  });

  function runSearch(raw) {
    const q = norm(raw);
    if (!q) return [];
    const tokens = q.split(" ");
    const seen = new Set();
    const hits = [];
    SEARCH.forEach((e) => {
      const words = e.hay.split(" ");
      if (!tokens.every((t) => words.some((w) => w.startsWith(t)))) return;
      const key = e.type + "|" + e.nName;
      if (seen.has(key)) return;
      seen.add(key);
      let score = TYPE_RANK[e.type] * 10;
      if (e.nName === q) score -= 40; else if (e.nName.startsWith(q)) score -= 25; else if (tokens.every((t) => e.nName.split(" ").some((w) => w.startsWith(t)))) score -= 12;
      hits.push({ e, score });
    });
    hits.sort((a, b) => a.score - b.score || a.e.name.localeCompare(b.e.name));
    return hits.map((h) => h.e);
  }

  /* ---------- DOM refs ---------- */
  const homePage = $("#homePage");
  const contentPage = $("#contentPage");
  const pageContent = $("#pageContent");
  const searchInput = $("#campusSearch");
  const searchSection = $("#searchSection");
  const resultsContainer = $("#resultsContainer");
  const resultCount = $("#resultCount");
  const welcomeSlot = $("#welcomeSlot");
  const profileModal = $("#profileModal");
  const floorLightbox = $("#floorLightbox");
  const MAX_RESULTS = 40;

  /* ---------- search UI ---------- */
  function renderSearch(force) {
    const raw = searchInput.value;
    const hasQuery = norm(raw).length > 0;
    searchSection.hidden = !hasQuery && !force;
    if (!hasQuery) { resultsContainer.innerHTML = ""; resultCount.textContent = "Start searching your campus."; return; }
    const all = runSearch(raw);
    const shown = all.slice(0, MAX_RESULTS);
    resultCount.textContent = all.length ? all.length + (all.length === 1 ? " result" : " results") + (all.length > MAX_RESULTS ? " · showing the first " + MAX_RESULTS + ", refine your search to narrow down" : "") : "No results";
    if (!all.length) {
      resultsContainer.innerHTML = '<div class="empty-state"><h3>No results found</h3><p>Try another name, department, office or location. For example: “principal”, “ISE”, “library” or a faculty name.</p></div>';
      return;
    }
    resultsContainer.innerHTML = shown.map((e) => `<a class="result-card" href="${esc(e.href)}"><span class="tile-icon sm">${ic(e.icon)}</span><span class="tile-copy"><strong>${esc(e.name)}</strong><small>${esc(e.sub)}</small></span><span class="chip">${esc(e.type)}</span></a>`).join("");
  }

  /* ---------- views ---------- */
  const back = (href, label) => `<a class="back-button" href="${href}" data-back>${ic("arrow-left")}<span>${esc(label || "Back")}</span></a>`;
  const heading = (iconName, eyebrow, title, sub) => `<div class="page-heading"><span class="page-icon">${ic(iconName)}</span><p class="eyebrow">${esc(eyebrow)}</p><h1>${esc(title)}</h1>${sub ? `<p class="lead">${esc(sub)}</p>` : ""}</div>`;
  const note = (text) => `<p class="data-note">${ic("info")}<span>${esc(text)}</span></p>`;

  function viewDepartments() {
    return back("#/home", "Home") + heading("building-2", "RYMEC campus directory", "Choose department", "Which department would you like to explore?") +
      `<div class="tile-grid">${DEPTS.map((d) => `<a class="tile" href="${deptHref(d.key)}"><span class="tile-icon">${ic(d.icon)}</span><span class="tile-copy"><strong>${esc(d.short)}</strong><small>${esc(d.title)}</small><em>${deptCount(d)} listed</em></span>${ic("chevron-right", "tile-go")}</a>`).join("")}</div>` +
      note("Tap any faculty member to see their qualification and department floor plan where available.");
  }

  function viewDept(key) {
    const d = deptByKey[key];
    if (!d) return viewNotFound();
    const cards = d.items.map(([name, desc]) => {
      const p = personByName[norm(name)];
      const parts = desc.split(" · ");
      return `<a class="faculty-card" href="${personHref(p)}" data-q="${esc(norm(name + " " + desc))}"><span class="avatar">${esc(initials(name))}</span><span class="tile-copy"><strong>${esc(name)}</strong><small>${esc(parts[0])}</small>${parts.length > 1 ? `<em>${esc(parts.slice(1).join(" · "))}</em>` : ""}</span>${ic("chevron-right", "tile-go")}</a>`;
    }).join("");
    return back("#/departments", "All departments") + heading(d.icon, "Faculty directory", d.title, deptCount(d) + " faculty and staff entries") +
      `<label class="directory-search">${ic("search")}<input id="facultyFilter" type="search" placeholder="Filter this department…" aria-label="Filter faculty in this department" autocomplete="off"></label>
       <p class="filter-count" id="facultyCount" aria-live="polite"></p>
       <div class="faculty-list" id="facultyList">${cards}</div>
       <div class="empty-state" id="facultyEmpty" hidden><h3>No matching faculty</h3><p>Try a different name or designation.</p></div>` +
      note("Tap a faculty member to open their profile and view their building floor plan.");
  }

  function viewPerson(id) {
    const p = people[Number(id)];
    if (!p) return viewNotFound();
    const first = p.roles[0];
    const allFloors = [];
    const allFloorNotes = {};
    const roleBlocks = p.roles.map((r) => {
      const locInfo = getRoleLocation(r);
      locInfo.floors.forEach((fk) => {
        if (!allFloors.includes(fk)) allFloors.push(fk);
        const fn = locInfo.floorNotes[fk];
        if (fn) {
          allFloorNotes[fk] = allFloorNotes[fk] ? (allFloorNotes[fk].includes(fn) ? allFloorNotes[fk] : allFloorNotes[fk] + " · " + fn) : fn;
        }
      });
      return `<section class="detail-block"><h2>${ic(deptByKey[r.dept].icon)}<a href="${deptHref(r.dept)}">${esc(deptByKey[r.dept].title)}</a></h2>
        <dl class="detail-grid"><div><dt>Designation</dt><dd>${esc(r.designation)}</dd></div><div><dt>Qualification / specialization</dt><dd>${esc(r.qual || "Not provided")}</dd></div><div><dt>Office / location</dt><dd>${esc(locInfo.text)}</dd></div></dl></section>`;
    }).join("");
    const floorSection = allFloors.length
      ? renderFloorPlans(allFloors, "Location & floor plan", allFloorNotes)
      : note("Floor plan for this department block is not yet available. Check the Campus Map for block location.");
    const quals = Array.from(new Set(p.roles.map((r) => r.qual).filter(Boolean)));
    return back(deptHref(first.dept), "Back") +
      `<div class="profile-panel"><span class="avatar xl">${esc(initials(p.name))}</span><p class="eyebrow">Faculty profile</p><h1>${esc(p.name)}</h1><p class="lead">${esc(p.roles.map((r) => r.designation).join(" · "))}</p>${quals.length ? `<p class="qual-pill">${esc(quals.join(" · "))}</p>` : ""}</div>` +
      roleBlocks + floorSection +
      (allFloors.length ? note("Floor plans are matched to the faculty member's profession and department. Tap any diagram to zoom in.") : "");
  }

  function viewLabs() {
    return back("#/home", "Home") + heading("flask-conical", "RYMEC campus directory", "Laboratories", "Choose a department to see its laboratories.") +
      `<div class="tile-grid">${LAB_DEPTS.map((d) => { const n = labsFor(d.key).length; return `<a class="tile" href="#/labs/${d.key}"><span class="tile-icon">${ic(d.icon)}</span><span class="tile-copy"><strong>${esc(d.label)}</strong><small>${n ? n + (n === 1 ? " laboratory listed" : " laboratories listed") : "Details not yet added"}</small></span>${ic("chevron-right", "tile-go")}</a>`; }).join("")}</div>` +
      note("Laboratory names and floor locations match the Main Building and EEE Block floor plans.");
  }

  function viewLabDept(key) {
    const d = LAB_DEPTS.find((x) => x.key === key);
    if (!d) return viewNotFound();
    const labs = labsFor(key);
    const floorKeys = labs.map((l) => l.floor).filter(Boolean);
    return back("#/labs", "All departments") + heading(d.icon, "Laboratory directory", d.label + " Laboratories", labs.length ? labs.length + (labs.length === 1 ? " laboratory listed" : " laboratories listed") : "Laboratory details are being collected") +
      (labs.length ? `<div class="stack">${labs.map((l) => `<article class="info-card"><h3>${esc(l.name)}</h3><p>${esc(l.loc || "Room and floor: not yet verified.")}</p></article>`).join("")}</div>`
        : `<div class="empty-state"><h3>Details coming soon</h3><p>Verified laboratory names and locations for ${esc(d.label)} have not been added yet.</p></div>`) +
      renderFloorPlans(floorKeys, "Floor plan") +
      note("Tap any floor plan to inspect exact room positions.");
  }

  function viewOffice(id) {
    const o = officeById[id];
    if (!o) return viewNotFound();
    const related = o.people ? people.filter(o.people) : [];
    const rel = o.people ? `<section class="detail-block"><h2>${ic("users")}${esc(o.peopleTitle)}</h2>${related.length ? `<div class="stack">${related.map((p) => `<a class="faculty-card" href="${personHref(p)}"><span class="avatar">${esc(initials(p.name))}</span><span class="tile-copy"><strong>${esc(p.name)}</strong><small>${esc(p.roles.map((r) => r.designation + " · " + deptByKey[r.dept].short).join(" / "))}</small>${p.roles.some((r) => r.qual) ? `<em>${esc(Array.from(new Set(p.roles.map((r) => r.qual).filter(Boolean))).join(" · "))}</em>` : ""}</span>${ic("chevron-right", "tile-go")}</a>`).join("")}</div>` : '<p class="muted">No one has been listed for this office in the supplied data.</p>'}</section>` : "";
    const statusHtml = o.verified
      ? `<p class="status-line ok">${ic("check")}<span>Shown on floor plan</span></p>`
      : `<p class="status-line">${ic("alert")}<span>Exact room or counter: confirm at Reception</span></p>`;
    return back("#/home", "Home") + heading(o.icon, "Office & student services", o.name, o.loc) +
      `<article class="info-card"><h3>About</h3><p>${esc(o.about)}</p>${statusHtml}</article>` +
      renderFloorPlans(o.floors || [], "Floor plan") + rel +
      `<div class="action-row">${o.place ? `<a class="btn-secondary" href="#/place/${o.place}">${ic("map-pin")}<span>View ${esc(placeById[o.place].name)}</span></a>` : ""}<a class="btn-secondary" href="#/map">${ic("map")}<span>Open campus map</span></a>${o.id === "hod" ? `<a class="btn-secondary" href="#/departments">${ic("building-2")}<span>Browse departments</span></a>` : ""}</div>` +
      note("Tap any floor plan above to zoom in and view room labels.");
  }

  function viewMap() {
    return back("#/home", "Home") + heading("map-pinned", "RYMEC · Ballari", "Campus Map", "Tap a numbered marker, or pick a location from the list below.") +
      `<div class="map-tools"><button type="button" class="chip-btn" data-action="map-zoom" aria-pressed="${mapZoom}">${ic("search")}<span>${mapZoom ? "Zoom out" : "Zoom in"}</span></button><button type="button" class="chip-btn" data-action="map-labels" aria-pressed="${mapLabels}">${ic("map-pin")}<span>Labels</span></button></div>
       <div class="map-viewport" id="mapViewport"><div class="campus-map-frame${mapZoom ? " zoomed" : ""}${mapLabels ? " labels-on" : ""}" id="mapFrame">
         <picture><img class="campus-map-image" src="RYMEC-CampusConnect-Map.png" width="1672" height="941" alt="RYMEC campus aerial map" decoding="async"></picture>
         ${PLACES.map((p) => `<a class="map-hotspot side-${p.side || "right"}" href="#/place/${p.id}" style="left:${p.x}%;top:${p.y}%" aria-label="Location ${p.n}: ${esc(p.name)}"><span class="hs-num">${p.n}</span><span class="hs-label">${esc(p.label || p.name)}</span></a>`).join("")}
       </div></div>
       <p class="map-help">${ic("hand")}<span>Use “Zoom in” on small screens, then drag the map to move around.</span></p>
       <h2 class="list-title">Location guide</h2>
       <div class="map-place-list">${PLACES.map((p) => `<a class="map-place-row" href="#/place/${p.id}"><span class="num">${p.n}</span><span class="tile-icon sm">${ic(p.icon)}</span><span class="tile-copy"><strong>${esc(p.name)}</strong><small>${esc(p.summary)}</small></span>${ic("chevron-right", "tile-go")}</a>`).join("")}</div>`;
  }

  function viewPlace(id) {
    const p = placeById[id];
    if (!p) return viewNotFound();
    const icons = ["user-round", "users", "clipboard-check", "building-2", "graduation-cap", "flask-conical", "layers"];
    const cards = p.sections.map(([title, href], i) => {
      const inner = `<span class="tile-icon sm">${ic(icons[i % icons.length])}</span><span class="tile-copy"><strong>${esc(title)}</strong><small>${href ? "View details" : "Details not yet available"}</small></span>`;
      return href ? `<a class="info-link" href="${href}">${inner}${ic("chevron-right", "tile-go")}</a>` : `<div class="info-link static">${inner}</div>`;
    }).join("");
    let floors = "";
    if (id === "main") floors = renderFloorPlans(["main-ground", "main-first", "main-second"], "Main Building floors (Ground, 1st & 2nd Floor)");
    else if (id === "electrical") floors = renderFloorPlans(["eee-layout"], "EEE Block floor plan (Ground & 1st Floor)");
    return back("#/map", "Back to Campus Map") + heading(p.icon, "Location " + p.n + " of " + PLACES.length, p.name, p.summary) +
      `<div class="tile-grid">${cards}</div>` + floors + note("Tap any floor plan picture to view it full screen and read room labels.");
  }

  const DEPT_MAP = { "CSE": "faculty", "CSE AIML": "aiml", "CSE CYBER SECURITY": "cseCyber", "CSE DATA SCIENCE": "cseData", "ISE": "ise", "ECE": "ece", "EEE": "eee", "MECHANICAL": "mechanical", "CIVIL": "civil" };
  function readProfile() {
    try { const v = JSON.parse(store.get("campusConnectStudentProfile") || "{}"); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; }
  }
  const hasProfile = (p) => Boolean(p.name && p.department && p.semester);

  function viewProfile() {
    const p = readProfile();
    const body = hasProfile(p) ? `<section class="student-card"><div class="student-top"><span class="avatar xl">${esc(initials(p.name))}</span><div><p class="eyebrow">Student</p><h2>${esc(p.name)}</h2><p>${esc(p.department)}</p></div></div>
        <dl class="student-grid"><div><dt>Department</dt><dd>${esc(p.department)}</dd></div><div><dt>Semester</dt><dd>${esc(p.semester)}</dd></div><div><dt>USN</dt><dd>${esc(p.usn || "Not added")}</dd></div><div><dt>Stored</dt><dd>On this device only</dd></div></dl>
        <div class="action-row">${DEPT_MAP[p.department] ? `<a class="btn-secondary" href="${deptHref(DEPT_MAP[p.department])}">${ic("users")}<span>My department faculty</span></a>` : ""}<button class="btn-primary" type="button" data-action="edit-profile">${ic("pencil")}<span>Edit profile</span></button></div></section>`
      : `<section class="student-card empty"><span class="tile-icon">${ic("user-plus")}</span><h2>Set up your student profile</h2><p>Add your name, department and semester. USN is optional.</p><button class="btn-primary" type="button" data-action="edit-profile">${ic("plus")}<span>Create profile</span></button></section>`;
    return heading("user-round", "Your CampusConnect", "Student Profile", "Your details stay on this device. No account or login is needed.") + body +
      `<p class="data-note">${ic("shield-check")}<span>Your profile is saved in this browser only and is never sent to a server.</span></p>`;
  }

  const viewNotFound = () => back("#/home", "Home") + `<div class="empty-state"><h3>Page not found</h3><p>That page does not exist. Use the menu below or go back to the home screen.</p></div>`;

  function renderWelcome() {
    const p = readProfile();
    welcomeSlot.innerHTML = hasProfile(p)
      ? `<section class="section"><div class="welcome-card"><span class="avatar">${esc(initials(p.name))}</span><div class="tile-copy"><strong>Hi, ${esc(p.name.split(/\s+/)[0])}</strong><small>${esc(p.department)} · ${esc(p.semester)}</small></div>${DEPT_MAP[p.department] ? `<a class="btn-secondary sm" href="${deptHref(DEPT_MAP[p.department])}"><span>My department</span></a>` : ""}</div></section>`
      : `<section class="section"><a class="welcome-card prompt" href="#/profile"><span class="tile-icon sm">${ic("user-plus")}</span><div class="tile-copy"><strong>Create your student profile</strong><small>Name, department and semester — saved on this device</small></div>${ic("chevron-right", "tile-go")}</a></section>`;
  }

  /* ---------- router (hash based: works from file://, Live Server and Android back button) ---------- */
  let depth = 0;
  function syncDepth(initial) {
    const st = history.state;
    if (initial) { depth = st && typeof st.d === "number" ? st.d : 0; try { history.replaceState({ d: depth }, ""); } catch (e) {} return; }
    if (st && typeof st.d === "number") depth = st.d;
    else { depth += 1; try { history.replaceState({ d: depth }, ""); } catch (e) {} }
  }

  function setNav(name) { $$(".nav-item").forEach((a) => { const on = a.dataset.nav === name; a.classList.toggle("active", on); if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }); }
  function showContent(html, nav) {
    homePage.hidden = true; contentPage.hidden = false;
    pageContent.innerHTML = html; hydrate(pageContent);
    /* Trigger page entrance animation */
    pageContent.classList.remove("page-enter"); void pageContent.offsetWidth; pageContent.classList.add("page-enter");
    setNav(nav); window.scrollTo(0, 0);
    const h1 = $("h1", pageContent); if (h1) { h1.tabIndex = -1; h1.focus({ preventScroll: true }); }
  }
  function showHome(nav, focusSearch) {
    contentPage.hidden = true; homePage.hidden = false;
    renderWelcome(); hydrate(welcomeSlot); setNav(nav);
    renderSearch(nav === "search");
    window.scrollTo(0, 0);
    if (focusSearch) searchInput.focus();
  }

  function route() {
    const parts = location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map((s) => { try { return decodeURIComponent(s); } catch (e) { return s; } });
    const [name, arg] = parts;
    switch (name) {
      case "search": showHome("search", true); break;
      case "departments": showContent(viewDepartments(), "departments"); break;
      case "dept": showContent(viewDept(arg), "departments"); bindFilter(); break;
      case "person": showContent(viewPerson(arg), "departments"); break;
      case "labs": showContent(arg ? viewLabDept(arg) : viewLabs(), "home"); break;
      case "office": showContent(viewOffice(arg), "home"); break;
      case "map": showContent(viewMap(), "map"); break;
      case "place": showContent(viewPlace(arg), "map"); break;
      case "profile": showContent(viewProfile(), "profile"); break;
      case "home": case undefined: showHome("home"); break;
      default: showContent(viewNotFound(), "home");
    }
  }

  function bindFilter() {
    const input = $("#facultyFilter"); if (!input) return;
    const cards = $$(".faculty-card", $("#facultyList"));
    const countEl = $("#facultyCount"), empty = $("#facultyEmpty");
    const apply = () => {
      const q = norm(input.value); const tokens = q ? q.split(" ") : []; let n = 0;
      cards.forEach((c) => { const show = tokens.every((t) => c.dataset.q.includes(t)); c.hidden = !show; if (show) n++; });
      empty.hidden = n > 0;
      countEl.textContent = q ? n + " of " + cards.length + " shown" : "";
    };
    input.addEventListener("input", apply);
  }

  /* ---------- theme ---------- */
  function applyTheme(theme, save) {
    const night = theme === "night";
    document.documentElement.dataset.theme = night ? "night" : "day";
    const btn = $("#themeToggleButton");
    const label = night ? "Switch to day mode" : "Switch to night mode";
    btn.setAttribute("aria-checked", String(night)); btn.setAttribute("aria-label", label); btn.title = label;
    $(".theme-toggle-knob", btn).innerHTML = ic(night ? "sun" : "moon");
    $("#themeModeLabel").textContent = night ? "Night" : "Day";
    const meta = $('meta[name="theme-color"]'); if (meta) meta.content = night ? "#09090B" : "#102b4c";
    if (save) store.set("campusConnectTheme", night ? "night" : "day");
  }

  /* ---------- floor plan lightbox ---------- */
  let lastLightboxFocus = null;
  function openFloorLightbox(key) {
    const fp = FLOOR_PLANS[key];
    if (!fp) return;
    $("#lightboxTitle").textContent = fp.title;
    const img = $("#lightboxImg");
    img.src = fp.img;
    img.alt = fp.alt;
    $("#lightboxCaption").textContent = fp.highlights;
    lastLightboxFocus = document.activeElement;
    floorLightbox.hidden = false;
    document.body.classList.add("modal-open");
    $("#closeLightbox").focus();
  }
  function closeFloorLightbox() {
    floorLightbox.hidden = true;
    document.body.classList.remove("modal-open");
    if (lastLightboxFocus && lastLightboxFocus.focus) lastLightboxFocus.focus();
  }

  /* ---------- profile editor ---------- */
  let lastFocus = null;
  function openProfileEditor() {
    const p = readProfile();
    $("#profileName").value = p.name || ""; $("#profileUsn").value = p.usn || "";
    $("#profileDepartment").value = p.department || ""; $("#profileSemester").value = p.semester || "";
    clearErrors();
    lastFocus = document.activeElement;
    profileModal.hidden = false; document.body.classList.add("modal-open");
    $("#profileName").focus();
  }
  function closeProfileEditor() {
    profileModal.hidden = true; document.body.classList.remove("modal-open");
    if (lastFocus && lastFocus.focus) lastFocus.focus();
  }
  function clearErrors() {
    $$(".field-error", profileModal).forEach((e) => { e.textContent = ""; });
    $$("input,select", profileModal).forEach((i) => i.removeAttribute("aria-invalid"));
    $("#profileSaveMessage").textContent = "";
  }
  function setError(inputId, errId, msg) { $("#" + errId).textContent = msg; $("#" + inputId).setAttribute("aria-invalid", "true"); }
  function submitProfile(e) {
    e.preventDefault(); clearErrors();
    const data = { name: $("#profileName").value.trim().replace(/\s+/g, " "), usn: $("#profileUsn").value.trim().replace(/\s+/g, "").toUpperCase(), department: $("#profileDepartment").value, semester: $("#profileSemester").value };
    let first = null;
    const fail = (id, err, msg) => { setError(id, err, msg); first = first || $("#" + id); };
    if (data.name.length < 2) fail("profileName", "errName", "Please enter your name (at least 2 characters).");
    if (data.usn && !/^[A-Z0-9]{6,15}$/.test(data.usn)) fail("profileUsn", "errUsn", "USN should be 6–15 letters or digits, or leave it empty.");
    if (!data.department) fail("profileDepartment", "errDepartment", "Please select your department.");
    if (!data.semester) fail("profileSemester", "errSemester", "Please select your semester.");
    if (first) { first.focus(); return; }
    if (!store.set("campusConnectStudentProfile", JSON.stringify(data))) { $("#profileSaveMessage").textContent = "Could not save the profile in this browser (storage may be blocked)."; return; }
    closeProfileEditor();
    if (location.hash.indexOf("#/profile") === 0) showContent(viewProfile(), "profile"); else renderWelcome();
    hydrate(welcomeSlot);
  }

  /* ---------- one set of delegated listeners ---------- */
  document.addEventListener("click", (e) => {
    const a = e.target.closest("a[href^='#/']");
    if (a) {
      if (a.hasAttribute("data-back") && depth > 0) { e.preventDefault(); history.back(); return; }
      if (a.getAttribute("href") === location.hash || (a.getAttribute("href") === "#/home" && !location.hash)) { e.preventDefault(); route(); return; }
    }
    const act = e.target.closest("[data-action]");
    if (!act) return;
    const action = act.dataset.action;
    if (action === "edit-profile") openProfileEditor();
    if (action === "open-floor") openFloorLightbox(act.dataset.floor);
    if (action === "map-zoom" || action === "map-labels") {
      const frame = $("#mapFrame"), viewport = $("#mapViewport"); if (!frame) return;
      if (action === "map-zoom") {
        mapZoom = !mapZoom; frame.classList.toggle("zoomed", mapZoom);
        $("span", act).textContent = mapZoom ? "Zoom out" : "Zoom in";
        if (mapZoom) { mapLabels = true; frame.classList.add("labels-on"); const lb = $('[data-action="map-labels"]'); if (lb) lb.setAttribute("aria-pressed", "true"); viewport.scrollLeft = (viewport.scrollWidth - viewport.clientWidth) / 2; } else viewport.scrollLeft = 0;
        act.setAttribute("aria-pressed", String(mapZoom));
      } else { mapLabels = !mapLabels; frame.classList.toggle("labels-on", mapLabels); act.setAttribute("aria-pressed", String(mapLabels)); }
    }
  });
  window.addEventListener("hashchange", () => { syncDepth(false); route(); });
  document.addEventListener("keydown", (e) => {
    if (!floorLightbox.hidden) {
      if (e.key === "Escape") { closeFloorLightbox(); return; }
    } else if (!profileModal.hidden) {
      if (e.key === "Escape") { closeProfileEditor(); return; }
      if (e.key === "Tab") {
        const f = $$("button, input, select, a[href]", profileModal).filter((x) => !x.disabled && x.offsetParent !== null);
        if (!f.length) return;
        const firstEl = f[0], lastEl = f[f.length - 1];
        if (e.shiftKey && document.activeElement === firstEl) { e.preventDefault(); lastEl.focus(); }
        else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); firstEl.focus(); }
      }
    } else if (e.key === "Escape" && document.activeElement === searchInput && searchInput.value) { searchInput.value = ""; renderSearch(location.hash === "#/search"); }
  });

  /* ---------- init ---------- */
  function init() {
    hydrate(document);
    applyTheme(store.get("campusConnectTheme") === "night" ? "night" : "day", false);
    $("#themeToggleButton").addEventListener("click", () => applyTheme(document.documentElement.dataset.theme === "night" ? "day" : "night", true));
    searchInput.addEventListener("input", () => renderSearch(location.hash === "#/search"));
    $("#closeProfile").addEventListener("click", closeProfileEditor);
    profileModal.addEventListener("click", (e) => { if (e.target === profileModal) closeProfileEditor(); });
    $("#closeLightbox").addEventListener("click", closeFloorLightbox);
    floorLightbox.addEventListener("click", (e) => { if (e.target === floorLightbox) closeFloorLightbox(); });
    $("#profileForm").addEventListener("submit", submitProfile);
    syncDepth(true);
    route();
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init); else init();

  /* Exposed only so the test suite can inspect data; not used by the app. */
  window.__CC_TEST__ = { people, SEARCH, PLACES, OFFICES, FLOOR_PLANS, getRoleLocation, runSearch };
})();
