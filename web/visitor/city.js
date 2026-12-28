// The city around the site: attractions, craft shops and food from the district guide, with how far each is.
import { esc, explore, feature, siteName } from "./core.js";
import { LISTING_ICONS, icon } from "./icons.js";
import { kmBetween, siteOrigin } from "./location.js";
import { isSight } from "./suggest.js";

export const city = () => (explore && feature("explore") ? explore : null);
export const shortName = (l) => l.name.replace(/ \(.+\)$/, "");
export const nearestFirst = (a, b) => (a.km ?? 1e9) - (b.km ?? 1e9);

// everything in the guide, nearest first. `from`: measure from here instead of from the site
export function listings(from = siteOrigin()) {
  return (city()?.listings || []).map((l) => ({ ...l, km: from && l.lat != null ? kmBetween(from, l) : null })).sort(nearestFirst);
}

// for a row of photos: standouts first, then others that aren't a day trip
export function photoRow(but = [], many = 6) {
  return listings().filter((l) => isSight(l) && l.image && !but.includes(l.id) && (l.km ?? 99) < 20)
    .sort((a, b) => b.must_visit - a.must_visit || nearestFirst(a, b)).slice(0, many);
}

// where to buy the district's own craft: shops and workshops that have it, nearest first
export const craftShops = () => listings().filter((l) => ["artisan", "shop", "market"].includes(l.category) && (l.kinds || []).includes(city().odop.kind));
export const foodNear = () => listings().find((l) => l.category === "food");

export const far = (km) => (km == null ? "" : km < 0.95 ? `${Math.max(1, Math.round(km * 10)) * 100} m away` : `${km < 9.95 ? km.toFixed(1) : Math.round(km)} km away`);
export const fromSite = (km) => (km == null ? "" : `${far(km).replace(" away", "")} from ${siteName()}`);
export const mapsLink = (l) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(l.maps || l.name)}`;

export const photo = (l) => (l.image ? `<img src="${esc(l.image)}" alt="" loading="lazy">` : `<span class="gl">${icon(LISTING_ICONS[l.category] || "pin")}</span>`);
export const cityRow = (l) => `<a class="row" data-k="c${esc(l.id)}" href="#/attraction/${esc(l.id)}">${photo(l)}<span class="tx"><b>${esc(shortName(l))}</b>
    <small><span>${esc(l.craft)}</span>${l.km != null ? `<span class="dot-sep">${far(l.km)}</span>` : ""}</small></span>${icon("next", "chev")}</a>`;
export const photoCards = (list, key) => `<div class="cards" data-k="${key}">${list.map((l) => `<a data-k="c${esc(l.id)}" href="#/attraction/${esc(l.id)}">
    <img src="${esc(l.image)}" alt="" loading="lazy" draggable="false"><b>${esc(shortName(l))}</b><small>${far(l.km)}</small></a>`).join("")}</div>`;
