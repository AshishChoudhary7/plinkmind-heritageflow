// Step 1 placeholder: proves each web app can reach the server and read the site content.
export async function showSiteSummary(el, role) {
  try {
    const [health, site] = await Promise.all([
      fetch("../api/health").then(r => r.json()),
      fetch("../api/site").then(r => r.json()),
    ]);
    el.innerHTML = `
      <div class="card"><b>${role}</b> &middot; connected to <b>${site.site.name}</b>
        <span class="status-ok">&#10003; server ${health.status}</span>
        <div class="muted">${site.site.note}</div></div>
      <div class="card">
        Zones: ${site.zones.map(z => `${z.id} ${z.name} (cap ${z.capacity})`).join(" &middot; ")}<br>
        Gates: ${site.gates.length} &middot; Scanners: ${site.scanners.length} &middot;
        Monuments: ${site.monuments.length} &middot; Nearby places: ${site.places.length}
      </div>
      <div class="card muted">This screen is a placeholder. The real ${role.toLowerCase()} arrives in a later build step.</div>`;
  } catch (e) {
    el.innerHTML = `<div class="card status-bad">Cannot reach the server: ${e}</div>`;
  }
}
