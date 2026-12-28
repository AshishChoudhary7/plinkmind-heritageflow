// "Me & my data", and the location test (#/gps).
import { esc, site, siteName, store, visitorId, words, zoneName } from "../core.js";
import { GPS_WORDS, gps as position, gpsPossible } from "../location.js";

export function gps() {
  if (!gpsPossible()) return `<h1>Location test</h1><p class="muted">This map isn't pinned to GPS yet, or this phone has no GPS.</p>`;
  const m = site.site.map;
  const W = 1000, H = Math.round(1000 * m.height / m.width);
  const on = !!store.get("locOptIn", false);
  const sh = position.shown, last = position.last;
  const perM = W / (site.paths?.metres_per_map_width || 100);
  const zones = site.zones.map((z) => `<polygon points="${z.polygon.map(([x, y]) => `${x * W},${y * H}`).join(" ")}"
      fill="#14213d14" stroke="#14213d88" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`).join("");
  const rawDot = last && last.inMap ? `<g transform="translate(${last.x * W},${last.y * H})">
      <circle r="${Math.max(10, last.acc * perM).toFixed(0)}" fill="#e8a93a22" stroke="#e8a93a" stroke-width="1.5" vector-effect="non-scaling-stroke"/>
      <circle r="9" fill="#e8a93a"/></g>` : "";
  const dot = sh ? `<g transform="translate(${sh.x * W},${sh.y * H})"><circle r="17" fill="#2ba8b5" stroke="#fff" stroke-width="3"
      vector-effect="non-scaling-stroke"/></g>` : "";
  return `<h1>Location test</h1>
    <p class="hush">Walk around holding the phone. The <b style="color:#2ba8b5">blue dot</b> is where the app places you
      (smoothed); the <b style="color:#c98a1c">orange dot and circle</b> are the raw GPS reading and how vague it is.</p>
    ${on ? "" : `<div class="panel" >Location sharing is off. Switch it on in <a href="#/me">Me</a> to test.</div>`}
    <div class="panel"><b>${esc(GPS_WORDS[position.status] || position.status)}</b>
      ${sh ? `<br>You're in <b>${sh.zone ? `Zone ${esc(sh.zone)} · ${esc(zoneName(sh.zone))}` : "a walkway"}</b>${sh.waiting ? " <span class=\"muted\">(checking the next reading before moving you)</span>" : ""}` : ""}
      ${last ? `<br><span class="hush">Last reading ${esc(last.at)} · accurate to about <b>${last.acc} m</b> ·
        ${last.lat.toFixed(6)}, ${last.lon.toFixed(6)}</span>` : ""}</div>
    <div class="map"><img src="${esc(m.image)}" alt="Map of ${esc(siteName())}">
      <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${zones}${rawDot}${dot}</svg></div>
    ${position.log.length ? `<table class="gps-log"><tr><th>Time</th><th>Accuracy</th><th>Zone</th><th></th></tr>
      ${position.log.map((r) => `<tr><td>${esc(r.at)}</td><td>${r.acc} m</td><td>${r.inMap ? esc(r.zone || "walkway") : "off map"}</td>
        <td class="muted">${r.used ? "used" : "skipped"}</td></tr>`).join("")}</table>` : ""}`;
}

export function me() {
  const opt = !!store.get("locOptIn", false);
  return `<h1>Me &amp; my data</h1>
    <div class="panel"><label class="switch"><span><b>Share my location anonymously</b><small>Helps everyone avoid crowds. Only a rough position on the ${esc(words().place.replace(/^the /, ""))} map is sent, never your name or number.</small></span>
      <input type="checkbox" id="locToggle" ${opt ? "checked" : ""}></label></div>
    <div class="panel"><b>What this app stores</b>
      <ul class="plainlist"><li>A random ID made on this phone: <code>${esc(visitorId())}</code></li>
        <li>Your ticket for today</li><li>Your map position, only if sharing is on (deleted after 30 minutes)</li></ul>
      <p class="hush">No name, phone number, email or photos. No cameras watch visitors.</p></div>
    <div class="panel"><b>Delete my data</b><p class="hush">Removes your ID, your position history and the link to
      your ticket from the site server, and clears this phone. It can't be undone.</p>
      <button class="soft danger big" id="deleteData">Delete my data</button></div>
    <p class="hush powered">Powered by <b>Plinkmind Audience Flow</b></p>`;
}
