// One nearby place of the site's own list, and reading a story aloud.
import { tr, language } from "../i18n.js";
import { icon } from "../icons.js";
import { app, esc, toast, ui } from "../core.js";

export function placeItem(p) {
  const days = Math.floor((Date.now() - new Date(p.last_updated)) / 86400000);
  return `<details class="item" data-k="${p.id}"><summary class="row"><span class="gl">${icon(p.category)}</span><span class="tx"><b>${esc(p.name)}</b><small>${esc(p.location)}</small></span>${icon("down", "chev")}</summary>
    <div class="more"><p>${esc(p.description)}</p><dl><dt>Price</dt><dd>${esc(p.price)}</dd><dt>Hours</dt><dd>${esc(p.hours)}</dd>
      <dt>Updated</dt><dd class="${days > 30 ? "stale" : ""}">${esc(p.last_updated)}${days > 30 ? " · may be out of date" : ""}</dd></dl></div></details>`;
}

export function hush() { if (ui.speaking) { ui.speaking = false; speechSynthesis.cancel(); } }

export function listen(m) {
  if (!("speechSynthesis" in window)) { toast("Audio isn't available on this phone."); return; }
  if (ui.speaking) { hush(); app.render(); return; }              // the same button stops it
  speechSynthesis.cancel();
  const hi = language() === "hi";
  const u = new SpeechSynthesisUtterance(hi ? `${tr(m.title)}। ${tr(m.story)}` : `${m.title}. ${m.story}`);
  u.lang = hi ? "hi-IN" : "en-IN"; u.rate = 0.95;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.toLowerCase().startsWith(hi ? "hi" : "en-in"));
  if (voice) u.voice = voice;
  else if (hi) toast("Hindi voice isn't installed on this phone, so it may read in another voice.");
  u.onend = u.onerror = () => { if (ui.speaking) { ui.speaking = false; app.render(); } };
  ui.speaking = true;
  speechSynthesis.speak(u);
  app.render();
}
