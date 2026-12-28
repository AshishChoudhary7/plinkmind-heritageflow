// Update what is on screen without rebuilding it. Screens are still written as HTML text, but only the parts that differ
// from what is showing are touched. So a map stays loaded, a scroll position, an open menu, a running animation or a
// finger mid-drag survives a crowd or GPS update.
//
// Marks in the HTML:  id or data-k   this is the same element as before, wherever it now sits among its neighbours
//                     (a <details> stays open or shut as the person left it)
//                     data-keep      never touch the inside or the attributes of this element (e.g. a playing video)

const key = (n) => (n.nodeType === 1 ? n.id || n.getAttribute("data-k") || "" : "");
const same = (a, b) => a.nodeType === b.nodeType && a.nodeName === b.nodeName && key(a) === key(b);

// Make the children of `el` match the children of `next` (which is used up).
export function morph(el, next) {
  let old = el.firstChild;
  for (const want of [...next.childNodes]) {
    let match = old && same(old, want) ? old : null;
    if (!match && key(want)) {                              // a marked element may have moved down: look for it
      for (let n = old; n; n = n.nextSibling) if (same(n, want)) { match = n; break; }
    }
    if (!match) { el.insertBefore(want, old); continue; }
    while (old !== match) { const gone = old; old = old.nextSibling; gone.remove(); }
    update(match, want);
    old = match.nextSibling;
  }
  while (old) { const gone = old; old = old.nextSibling; gone.remove(); }
}

function update(node, want) {
  if (node.nodeType !== 1) {
    if (node.nodeValue !== want.nodeValue) node.nodeValue = want.nodeValue;
    node.__en = want.__en;                                  // the English behind a translated text (i18n.js)
    return;
  }
  if (node.hasAttribute("data-keep") || node.isEqualNode(want)) return;
  const wasChecked = node.hasAttribute("checked"), wasPicked = picked(node);
  for (const { name } of [...node.attributes]) if (!want.hasAttribute(name) && !(name === "open" && node.nodeName === "DETAILS")) node.removeAttribute(name);
  for (const { name, value } of want.attributes) if (node.getAttribute(name) !== value) node.setAttribute(name, value);
  morph(node, want);
  // Once a person has used a control, its HTML attribute no longer moves it. When the app changes the choice, set the
  // real state as well; when it doesn't, leave what the person did.
  if (wasChecked !== node.hasAttribute("checked")) node.checked = !wasChecked;
  if (picked(node) !== wasPicked) node.value = picked(node) ?? node.options[0]?.value;
}

const picked = (n) => (n.nodeName === "SELECT" ? [...n.options].find((o) => o.hasAttribute("selected"))?.value : undefined);
