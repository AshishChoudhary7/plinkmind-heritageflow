// Explore: the city around the site. The district's own craft (ODOP) comes first, then every place, with one Filter button.
// Also the digital reconstruction page.
import { language } from "../i18n.js";
import { APP_AR, AR_DEMO_POSTER, AR_DEMO_VIDEO, CATS, IN_APP, MODEL_URL, esc, explore, feature, site } from "../core.js";
import { icon } from "../icons.js";
import { city, cityRow, craftShops, far, fromSite, listings, mapsLink, photo, photoCards, shortName } from "../city.js";
import { search } from "../suggest.js";
import { hindi } from "../i18n.js";
import { placeItem } from "./place.js";

// ------------------------------------------------------------------ what is being shown
// types and crafts: any of these (nothing chosen = all). from: where distances are measured from, if not the site
const fresh = () => ({ types: [], crafts: [], must: false, sort: "near" });
export const guide = { ...fresh(), q: "", all: false, origin: null };
export const clearFilters = () => Object.assign(guide, fresh(), { origin: null, all: false });

const TYPES = { sights: ["Sights", ["sight"]], nature: ["Nature", ["nature"]], shops: ["Crafts and shops", ["artisan", "shop", "market"]], food: ["Food", ["food"]] };
const CRAFTS = { pottery: "Pottery", textile: "Textiles", jewellery: "Jewellery", wood: "Wood & toys", stone: "Stone" };
const SORTS = { near: "Nearest to this site", me: "Nearest to me", must: "Must visit first" };

const everything = () => (city() ? listings(guide.sort === "me" && guide.origin ? guide.origin : undefined)
  : site.places.map((p) => ({ ...p, area: p.location, craft: p.location, plain: true })));
const typeOf = (l) => (l.plain ? l.category : Object.keys(TYPES).find((t) => TYPES[t][1].includes(l.category)));
const typeName = (t) => TYPES[t]?.[0] || CATS[t] || t;
const fits = (l, f) => (!f.types.length || f.types.includes(typeOf(l))) && (!f.crafts.length || f.crafts.some((c) => (l.kinds || []).includes(c))) && (!f.must || l.must_visit);

function chosen(f = guide) {
  let list = everything().filter((l) => fits(l, f));
  if (guide.q.trim()) list = search(list.map((l) => ({ l, names: [l.name, hindi(l.name), hindi(shortName(l)), l.craft, hindi(l.craft)], about: [l.area, l.summary, l.description] })), guide.q).map((x) => x.l);
  else if (f.sort === "must") list = [...list].sort((a, b) => !!b.must_visit - !!a.must_visit);          // still nearest first within each half
  return list;
}

const applied = () => [...guide.types.map((t) => ["types", t, typeName(t)]), ...guide.crafts.map((c) => ["crafts", c, CRAFTS[c]]), ...(guide.must ? [["must", "1", "Must visit"]] : []), ...(guide.sort !== "near" ? [["sort", "near", SORTS[guide.sort]]] : [])];

// ------------------------------------------------------------------ the filter window: choose, see how many are left, show them
let draft = null;
export function filterSheet() {
  draft ||= { types: [...guide.types], crafts: [...guide.crafts], must: guide.must, sort: guide.sort };
  const all = everything(), count = (f) => all.filter((l) => fits(l, { ...fresh(), ...f })).length, n = chosen(draft).length;
  const tick = (group, key, label, many) => `<label class="opt"><input type="checkbox" data-f="${group}" value="${key}" ${draft[group].includes(key) ? "checked" : ""}><span>${esc(label)}</span><small>${many}</small></label>`;
  const types = [...new Set(all.map(typeOf))].filter(Boolean), crafts = Object.keys(CRAFTS).filter((c) => all.some((l) => (l.kinds || []).includes(c)));
  return `<div class="fs-head"><h2 id="fsT">Filter</h2><button class="icon-btn" data-fs="close" aria-label="Close">${icon("close")}</button></div>
    <div class="fs-body"><fieldset><legend>Kind of place</legend>${types.map((t) => tick("types", t, typeName(t), count({ types: [t] }))).join("")}</fieldset>
      ${crafts.length > 1 ? `<fieldset><legend>Craft</legend>${crafts.map((c) => tick("crafts", c, CRAFTS[c], count({ crafts: [c] }))).join("")}</fieldset>` : ""}
      ${city() ? `<label class="switch"><span><b>Must visit only</b></span><input type="checkbox" data-f="must" ${draft.must ? "checked" : ""}></label>
      <fieldset><legend>Sort by</legend>${Object.entries(SORTS).map(([k, v]) => `<label class="opt"><input type="radio" name="sort" data-f="sort" value="${k}" ${draft.sort === k ? "checked" : ""}><span>${v}</span></label>`).join("")}</fieldset>` : ""}</div>
    <div class="fs-foot"><button class="soft" data-fs="clear">Clear all</button><button class="gold" data-fs="show" ${n ? "" : "disabled"}>${n ? `Show ${n} places` : "No places match"}</button></div>`;
}
export function changeDraft(el) {
  const f = el.dataset.f;
  if (f === "must") draft.must = el.checked; else if (f === "sort") draft.sort = el.value;
  else draft[f] = el.checked ? [...draft[f], el.value] : draft[f].filter((v) => v !== el.value);
}
export function endFilter(how) {          // "show" keeps the choices, "clear" empties the window, "close" forgets them
  if (how === "clear") { draft = fresh(); return true; }
  if (how === "show") Object.assign(guide, draft, { all: false });
  draft = null; return false;
}
// the chips under the search: one tap for what people look for most. The same choices as in the filter window
const quick = () => [...(city() ? [["must", "1", "Must visit", guide.must]] : []), ...["sights", "shops", "food", "nature"].concat([...new Set(everything().map(typeOf))]).filter((t, i, all) => t && all.indexOf(t) === i && everything().some((l) => typeOf(l) === t)).map((t) => ["types", t, typeName(t), guide.types.includes(t)])];
export function quickFilter(group, value) { if (group === "must") guide.must = !guide.must; else guide.types = guide.types.includes(value) ? guide.types.filter((v) => v !== value) : [...guide.types, value]; guide.all = false; }
export function dropFilter(group, value) { if (group === "must") guide.must = false; else if (group === "sort") guide.sort = "near"; else guide[group] = guide[group].filter((v) => v !== value); }

// ------------------------------------------------------------------ the page
const QUICK_ICON = { nature: "leaf", food: "food", shops: "craft", 1: "star" };
const MANY = 8;                 // rows shown before "Show all"

// the district's own craft: the largest thing on the page, with the places that sell it
function odop() {
  const o = explore.odop, shops = craftShops().slice(0, 4);
  return `<section class="odop-hero" data-k="odop"><a href="#/craft">${o.image ? `<img src="${esc(o.image)}" alt="${esc(o.product)}">` : ""}
      <span class="tx"><small>${esc(o.scheme)}</small><b>${esc(o.product)}</b><span>${esc(o.short || o.summary)}</span></span></a>
    ${shops.length ? `<h3>Where to buy it</h3><div class="buy">${shops.map((l) => `<a data-k="b${esc(l.id)}" href="#/attraction/${esc(l.id)}">${photo(l)}<span class="tx"><b>${esc(shortName(l))}</b><small>${far(l.km) || esc(l.area)}</small></span></a>`).join("")}</div>` : ""}
    <a class="more-link" href="#/craft">All crafts of ${esc(explore.district)}</a></section>`;
}

export function exploreBody() {
  const list = chosen(), on = applied(), more = on.filter(([g]) => g === "crafts" || g === "sort"), chips = quick(), short = !guide.all && list.length > MANY + 2 ? list.slice(0, MANY) : list, rowOf = (l) => (l.plain ? placeItem(l) : cityRow(l));
  return `${city() ? odop() : ""}
    <h2 class="sec" id="exploreTop" data-k="h-places">${city() ? "Places to visit" : "Nearby Places"}</h2>
    <div class="find" data-k="find"><div class="search">${icon("search")}<input id="eq" type="text" inputmode="search" enterkeyhint="search" autocomplete="off" placeholder="Search places or crafts" aria-label="Search places or crafts"></div>
      <button class="filter-btn ${on.length ? "on" : ""}" id="openFilter" aria-haspopup="dialog">${icon("filter")}<span>Filter</span>${on.length ? `<i>${on.length}</i>` : ""}</button></div>
    ${chips.length > 1 ? `<div class="chips quick" role="group" aria-label="Quick filters" data-k="quick">${chips.map(([g, v, label, yes]) => `<button class="chip ${yes ? "on" : ""}" data-k="q${g}${v}" data-quick="${g}" data-value="${esc(v)}" aria-pressed="${yes}">${icon(yes ? "check" : QUICK_ICON[v] || "landmark")}<span>${esc(label)}</span></button>`).join("")}</div>` : ""}
    ${more.length ? `<div class="applied" data-k="applied">${more.map(([g, v, label]) => `<button data-k="x${g}${v}" data-drop="${g}" data-value="${esc(v)}" aria-label="Remove filter: ${esc(label)}"><span>${esc(label)}</span>${icon("close")}</button>`).join("")}</div>` : ""}
    <p class="count" data-k="count">${list.length === 1 ? "1 place" : `${list.length} places`}</p>
    ${short.length ? `<div class="rows ${city() ? "" : "open"}" data-k="places">${short.map(rowOf).join("")}</div>` : `<p class="hush" data-k="places">Nothing matches. Try fewer filters or another word.</p>`}
    ${short.length < list.length ? `<button class="soft big" data-guide="all" data-k="more">Show all ${list.length}</button>` : ""}
    ${city() ? CREDITS : ""}`;
}

export const exploreScreen = () => `<h1>${city() ? `Explore ${esc(explore.district)}` : "Explore"}</h1>${exploreBody()}`;

const CREDITS = `<p class="hush" data-k="credits">Photos: Wikimedia Commons contributors. Map data © OpenStreetMap contributors.</p>`;
const back = `<button class="icon-btn" data-back aria-label="Back">${icon("back")}</button>`;

// ------------------------------------------------------------------ one place in the city: the photo, how to get there, then the details
export function attraction(id) {
  const l = listings().find((x) => x.id === id);
  if (!l) return `<div class="head">${back}<div class="tx"><h1>Not found</h1></div></div>`;
  const close = l.lat == null ? [] : listings(l).filter((x) => x.id !== id && x.image && x.km < 8).slice(0, 4);
  const best = { morning: "Best in the morning", evening: "Best in the evening" }[l.best];
  return `<div class="shot ${l.image ? "" : "plain-shot"}" data-k="shot">${l.image ? `<img src="${esc(l.image)}" alt="${esc(shortName(l))}">` : ""}${back}</div>
    <h1 class="after-shot">${esc(shortName(l))}</h1>
    <p class="facts" data-k="facts">${[l.craft, fromSite(l.km), best].filter(Boolean).map((t) => `<span class="dot-sep">${esc(t)}</span>`).join("")}</p>
    <a class="btn gold big" data-k="dirs" href="${mapsLink(l)}" data-seen="${esc(l.id)}" target="_blank" rel="noopener">${icon("go")}<span>Directions</span></a>
    <p class="story" data-k="text">${esc(l.summary)}</p>
    ${l.hours || l.price || l.address || l.phone ? `<dl class="details" data-k="dl">${l.hours ? `<dt>Hours</dt><dd>${esc(l.hours)}</dd>` : ""}${l.price ? `<dt>Price</dt><dd>${esc(l.price)}</dd>` : ""}${l.address ? `<dt>Address</dt><dd>${esc(l.address)}</dd>` : ""}${l.phone ? `<dt>Call</dt><dd><a class="tel" href="tel:${esc(l.phone.replace(/\s/g, ""))}">${esc(l.phone)}</a></dd>` : ""}</dl>` : ""}
    ${close.length ? `<h2 class="sec" data-k="h-close">Close to here</h2>${photoCards(close, "close")}` : ""}
    ${l.credit ? `<p class="hush" data-k="credit">${esc(l.credit)}</p>` : ""}`;
}

// the district's own craft, where to buy it, and its other crafts
export function craft() {
  if (!city()) return exploreScreen();
  const o = explore.odop, others = explore.gi_crafts.filter((g) => g.kind !== o.kind);
  const shops = craftShops(), more = listings().filter((l) => ["artisan", "shop", "market"].includes(l.category) && !shops.some((s) => s.id === l.id));
  return `<div class="head">${back}<div class="tx"><h1>Made in ${esc(explore.district)}</h1></div></div>
    <figure class="odop" data-k="odop">${o.image ? `<img src="${esc(o.image)}" alt="${esc(o.product)}">` : ""}<figcaption><b>${esc(o.product)}</b><p>${esc(o.summary)}</p><small>${esc(o.scheme)}</small></figcaption></figure>
    ${shops.length ? `<h2 class="sec" data-k="h-buy">Where to buy it</h2><div class="rows" data-k="buy">${shops.map(cityRow).join("")}</div>` : ""}
    ${others.length ? `<h2 class="sec" data-k="h-more">More crafts</h2><div class="carousel" data-k="crafts">${others.map((g) => `<article>${g.image ? `<img src="${esc(g.image)}" alt="" loading="lazy">` : ""}<b>${esc(g.name)}</b><p>${esc(g.summary)}</p></article>`).join("")}</div>` : ""}
    ${more.length ? `<div class="rows" data-k="morebuy">${more.map(cityRow).join("")}</div>` : ""}${CREDITS}`;
}

// ------------------------------------------------------------------ Digital reconstruction
// A site with its own rebuilt wall ("ar_wall") opens the live AR viewer. The others show a film of it for now.
export function ar() {
  const base = IN_APP ? APP_AR : "ar/", model = encodeURIComponent(new URL(MODEL_URL, location.href).href);      // public address, for Google's AR viewer
  const other = (href, glyph, title, sub) => `<a class="row lone" href="${href}"><span class="gl">${icon(glyph)}</span><span class="tx"><b>${title}</b><small>${sub}</small></span>${icon("next", "chev")}</a>`;
  const card = IN_APP && feature("ar"), live = site.site.ar_wall && !IN_APP && site.site.ar_view, film = { src: AR_DEMO_VIDEO, poster: AR_DEMO_POSTER, title: "See a ruined fort rebuilt", text: "Broken walls rise again on your screen, right where they stood." };
  return `<div class="head">${back}<div class="tx"><h1>Digital reconstruction</h1></div></div>
    ${live ? `<a class="odop ar-live" data-k="live" href="ar/rebuild.html?go"><img src="${esc(live.image)}" alt=""><span class="tx"><b>${esc(live.title)}</b><small>${esc(live.text)}</small><span class="btn gold big">${icon("camera")}<span>Open AR viewer</span></span></span></a>`
    : `<figure class="odop ar-film" data-k="film"><video data-keep src="${esc(film.src)}" poster="${esc(film.poster)}" autoplay muted loop playsinline controls preload="metadata" aria-label="${esc(film.title)}"></video>
      <figcaption><b>${esc(film.title)}</b><p>${esc(film.text)}</p></figcaption></figure>`}
    ${card ? `<a class="btn gold big" href="${APP_AR}card.html">Start Digital reconstruction</a>` : ""}
    <h2 class="sec">Try it where you are</h2>
    ${other(`${base}castle.html?lang=${language()}&model=${model}`, "cube", "Bring a fort into your room", "Stand a 3D fort on your floor or table and walk around it")}
    ${other(`${base}demo.html?lang=${language()}`, "camera", "Restore a ruin on camera", "Watch a model ruin rebuild itself in your camera view")}`;
}
