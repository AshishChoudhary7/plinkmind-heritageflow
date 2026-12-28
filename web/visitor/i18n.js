// Hindi for the visitor app. The screens are written in English; when Hindi is chosen, each screen is translated
// as it is drawn: exact texts from the dictionaries below (app text here, site content from the site and guide
// files), and patterns for sentences with changing parts (directions, times, numbers). Anything without a
// translation simply stays in English, so a new screen never breaks: it just needs its Hindi added here.

const UI = {
  // header, tabs, common
  "Site Wi-Fi": "साइट वाई-फ़ाई", "Offline: saved info": "ऑफ़लाइन: सहेजी जानकारी",
  "Home": "होम", "Map": "नक्शा", "Ticket": "टिकट", "Crowd": "भीड़", "Me": "मैं", "Main": "मुख्य",
  "Powered by": "संचालक:", "Go": "जाएँ", "Clear": "हटाएँ", "Show me": "दिखाएँ",
  "Comfortable": "आरामदायक", "Busy": "व्यस्त", "Crowded": "भीड़भाड़",
  "Comfortable now": "अभी आरामदायक", "Busy now": "अभी व्यस्त", "Crowded now": "अभी भीड़भाड़",
  // welcome
  "🔒 We never ask your name. This phone gets a random ID.": "🔒 हम कभी आपका नाम नहीं पूछते। इस फ़ोन को एक रैंडम आईडी मिलती है।",
  "Share my location anonymously": "मेरी लोकेशन गुमनाम रूप से साझा करें",
  "Helps us guide visitors away from crowded areas. You can change this any time.":
    "इससे हम आगंतुकों को भीड़ वाली जगहों से दूर रख पाते हैं। आप इसे कभी भी बदल सकते हैं।",
  "Start my visit": "मेरी यात्रा शुरू करें", "Start your visit": "अपनी यात्रा शुरू करें",
  // ticket
  "My Ticket": "मेरा टिकट", "Get my ticket": "मेरा टिकट लें", "Ticket number": "टिकट नंबर",
  "Get a QR ticket for today. It is saved on this phone, so it works at the gate even if the Wi-Fi drops.":
    "आज के लिए QR टिकट लें। यह इसी फ़ोन में सहेजा रहता है, इसलिए वाई-फ़ाई न होने पर भी गेट पर काम करता है।",
  "Bought a ticket at the counter? Staff can link it to this phone.": "काउंटर से टिकट लिया है? स्टाफ़ उसे इस फ़ोन से जोड़ सकता है।",
  "Not used yet": "अभी इस्तेमाल नहीं हुआ", "Visit finished": "यात्रा पूरी हुई", "Ready to scan": "स्कैन के लिए तैयार",
  "If the scanner can't read it, staff can type the ticket number. Works without internet.":
    "अगर स्कैनर इसे न पढ़ पाए, तो स्टाफ़ टिकट नंबर टाइप कर सकता है। बिना इंटरनेट के काम करता है।",
  "Ticket QR code": "टिकट का QR कोड",
  // home and guide
  "· before & after your visit": "· यात्रा से पहले और बाद में",
  "Show all": "सभी", "Pottery": "मिट्टी के बर्तन", "Textiles": "कपड़ा", "Jewellery": "आभूषण", "Sights": "दर्शनीय स्थल",
  "Food": "खाना", "Wood & toys": "लकड़ी और खिलौने", "Stone": "पत्थर",
  "One District One Product (ODOP)": "एक ज़िला एक उत्पाद (ODOP)",
  "Places worth a visit": "देखने लायक जगहें", "📍 Near me": "📍 मेरे पास", "⭐ Must visit": "⭐ ज़रूर देखें",
  "Directions ↗": "रास्ता ↗", "Source": "स्रोत", "Call": "कॉल करें", "No places match these filters.": "इन फ़िल्टर से कोई जगह नहीं मिली।",
  "Photos: Wikimedia Commons contributors, free licences (tap and hold a photo for its credit).":
    "फ़ोटो: विकिमीडिया कॉमन्स योगदानकर्ता, मुक्त लाइसेंस (श्रेय देखने के लिए फ़ोटो को दबाकर रखें)।",
  "Map & Guide": "नक्शा और गाइड", "Crowd Info": "भीड़ की जानकारी",
  "Filter by craft": "शिल्प के अनुसार छाँटें", "Sort and filter places": "जगहें छाँटें",
  // crowd
  "These are": "ये", "estimates": "अनुमान",
  "Entry is paused for a few minutes": "कुछ मिनटों के लिए प्रवेश रुका है", "to keep everyone comfortable.": "ताकि सबको आराम रहे।",
  "Waiting for crowd levels from the site…": "साइट से भीड़ की जानकारी का इंतज़ार…",
  // me
  "Me & my data": "मैं और मेरा डेटा", "What this app stores": "यह ऐप क्या सहेजता है",
  "A random ID made on this phone:": "इस फ़ोन पर बनी एक रैंडम आईडी:", "Your ticket for today": "आज का आपका टिकट",
  "Your map position, only if sharing is on (deleted after 30 minutes)":
    "नक्शे पर आपकी जगह, सिर्फ़ तब जब साझा करना चालू हो (30 मिनट बाद मिटा दी जाती है)",
  "No name, phone number, email or photos. No cameras watch visitors.":
    "न नाम, न फ़ोन नंबर, न ईमेल, न फ़ोटो। कोई कैमरा आगंतुकों पर नज़र नहीं रखता।",
  "Delete my data": "मेरा डेटा मिटाएँ",
  "Removes your ID, your position history and the link to your ticket from the site server, and clears this phone. It can't be undone.":
    "साइट सर्वर से आपकी आईडी, आपकी लोकेशन का इतिहास और टिकट से जुड़ाव हटाता है, और इस फ़ोन को साफ़ करता है। इसे वापस नहीं किया जा सकता।",
  "📡 Location test: see how accurate GPS is here": "📡 लोकेशन जाँच: देखें यहाँ GPS कितना सटीक है",
  "Language": "भाषा",
  // pass, home, explore (2026-12 layout)
  "Saved info": "सहेजी जानकारी", "Pass": "पास", "Explore": "घूमें", "Quiet": "शांत", "Quiet now": "अभी शांत",
  "Take me there": "वहाँ ले चलें", "My pass": "मेरा पास", "Get my pass": "मेरा पास लें", "Get your pass": "अपना पास लें",
  "One tap, no sign-up. You'll show it at the gate.": "एक टैप, कोई साइन-अप नहीं। इसे गेट पर दिखाना होगा।",
  "Your pass is ready": "आपका पास तैयार है", "Show my pass": "मेरा पास दिखाएँ", "Ready for the gate": "गेट के लिए तैयार",
  "Checked in": "प्रवेश हो गया", "Show it again at the gate when you leave.": "जाते समय इसे गेट पर फिर दिखाएँ।",
  "Thanks for visiting": "आने के लिए धन्यवाद", "Thanks for visiting.": "आने के लिए धन्यवाद।", "Thanks for visiting!": "आने के लिए धन्यवाद!",
  "Pass number": "पास नंबर", "Pass QR code": "पास का QR कोड",
  "Your pass for today. It's saved on this phone, so it works at the gate even without signal.":
    "आज का आपका पास। यह इसी फ़ोन में सहेजा रहता है, इसलिए सिग्नल न होने पर भी गेट पर काम करता है।",
  "If the scanner can't read it, staff can type the pass number.": "अगर स्कैनर इसे न पढ़ पाए, तो स्टाफ़ पास नंबर टाइप कर सकता है।",
  "Where to?": "कहाँ जाना है?", "Open map": "नक्शा खोलें", "Crowd now": "अभी भीड़", "See on map": "नक्शे पर देखें", "See all": "सभी देखें",
  "Starting from": "कहाँ से शुरू", "Choose a place…": "जगह चुनें…", "Areas": "क्षेत्र", "Route on map": "नक्शे पर रास्ता",
  "Camera guide": "कैमरा गाइड", "Crafts, food and sights": "शिल्प, खाना और दर्शनीय स्थल", "Nearby Places": "आसपास की जगहें",
  "Food, stay, transport": "खाना, ठहरना, परिवहन", "🔒 No sign-up. We never ask your name.": "🔒 कोई साइन-अप नहीं। हम कभी आपका नाम नहीं पूछते।",
  "Couldn't reach the server. Check your connection and try again.": "सर्वर से संपर्क नहीं हो पाया। अपना कनेक्शन जाँचें और फिर कोशिश करें।",
  "You're checked in. Enjoy your visit!": "आपका प्रवेश हो गया। यात्रा का आनंद लें!",
  "Close by: worth a visit": "पास में: देखने लायक",
  "✨ AR demo": "✨ AR डेमो", "AR demo": "AR डेमो", "See a ruined fort rebuilt": "खंडहर किले को फिर से बनते देखें", "See a ruined fort rebuilt in AR": "AR में खंडहर किले को फिर से बनते देखें",
  "At heritage sites, point your phone at a ruin and watch it restored on the spot. Try it yourself: bring a 3D fort into your room, turn it, resize it and walk around it.":
    "विरासत स्थलों पर, फ़ोन को किसी खंडहर की ओर करें और उसे वहीं फिर से बनते देखें। ख़ुद आज़माएँ: एक 3D किला अपने कमरे में लाएँ, उसे घुमाएँ, छोटा-बड़ा करें और उसके चारों ओर घूमें।",
  "📷 Try it with your camera": "📷 अपने कैमरे से आज़माएँ",
  "🧊 Try it yourself: bring a fort into your room": "🧊 ख़ुद आज़माएँ: एक किला अपने कमरे में लाएँ",
  "📷 Watch a ruin restore on camera": "📷 कैमरे पर खंडहर को फिर से बनते देखें", "See all places": "सभी जगहें देखें", "Close": "बंद करें",
  // location test
  "Location test": "लोकेशन जाँच", "Walk around holding the phone. The": "फ़ोन हाथ में लेकर घूमें।",
  "blue dot": "नीला बिंदु", "is where the app places you (smoothed); the": "दिखाता है कि ऐप आपको कहाँ मानता है;",
  "orange dot and circle": "नारंगी बिंदु और घेरा", "are the raw GPS reading and how vague it is.": "असली GPS रीडिंग और उसकी अनिश्चितता हैं।",
  "Location sharing is off.": "लोकेशन साझा करना बंद है।", "Waiting for the first GPS reading…": "पहली GPS रीडिंग का इंतज़ार…",
  "Using GPS.": "GPS इस्तेमाल हो रहा है।",
  "The phone's Location is switched off. Turn it on in the quick settings, then come back.":
    "फ़ोन की लोकेशन बंद है। क्विक सेटिंग्स में इसे चालू करें, फिर वापस आएँ।", "GPS puts you outside this map.": "GPS के अनुसार आप इस नक्शे से बाहर हैं।",
  "This phone can't get a GPS reading right now.": "यह फ़ोन अभी GPS रीडिंग नहीं ले पा रहा।",
  "Location is blocked for this page. Allow it in the browser's site settings (the lock icon by the address).":
    "इस पेज के लिए लोकेशन बंद है। ब्राउज़र की साइट सेटिंग में इसे चालू करें (पते के पास ताले का निशान)।",
  "Location sharing is off. Switch it on in": "लोकेशन साझा करना बंद है। इसे यहाँ चालू करें:", "to test.": "फिर जाँचें।",
  "You're in": "आप यहाँ हैं:", "a walkway": "रास्ते पर", "(checking the next reading before moving you)": "(जगह बदलने से पहले अगली रीडिंग जाँची जा रही है)",
  "Time": "समय", "Accuracy": "सटीकता", "Zone": "ज़ोन", "used": "इस्तेमाल", "skipped": "छोड़ी", "off map": "नक्शे से बाहर", "walkway": "रास्ता",
  // map and directions
  "From": "कहाँ से", "To": "कहाँ तक", "Choose where to go…": "कहाँ जाना है चुनें…", "📍 My position": "📍 मेरी जगह",
  "Avoid crowded areas": "भीड़ वाली जगहों से बचें", "📍 I'm here": "📍 मैं यहाँ हूँ", "Tap where you are…": "जहाँ आप हैं वहाँ टैप करें…",
  "🗺 Map overview": "🗺 नक्शा", "📱 AR guide": "📱 AR गाइड", "AR view": "AR दृश्य", "‹ Back": "‹ पीछे", "Next ›": "आगे ›",
  "Gates": "गेट", "Monuments": "स्मारक", "Facilities": "सुविधाएँ", "Zones": "ज़ोन", "Buildings": "इमारतें",
  "▶ Listen": "▶ सुनें", "Directions here": "यहाँ का रास्ता", "One-way walking": "एकतरफ़ा रास्ता",
  // emergency
  "🚨 Emergency: please leave now": "🚨 आपातकाल: कृपया अभी बाहर निकलें", "Show me the way out": "बाहर निकलने का रास्ता दिखाएँ",
  "Please leave calmly by the nearest exit and follow staff instructions.":
    "कृपया शांति से नज़दीकी निकास से बाहर जाएँ और स्टाफ़ के निर्देश मानें।",
  // messages
  "Audio isn't available on this phone.": "इस फ़ोन पर ऑडियो उपलब्ध नहीं है।",
  "Couldn't reach the site server. Try again on the site Wi-Fi.": "साइट सर्वर से संपर्क नहीं हो पाया। साइट वाई-फ़ाई पर फिर कोशिश करें।",
  "Your data has been deleted.": "आपका डेटा मिटा दिया गया है।",
  "Thanks! Your anonymous position helps manage crowds.": "धन्यवाद! आपकी गुमनाम लोकेशन भीड़ संभालने में मदद करती है।",
  "Location sharing is off. Your past positions were deleted.": "लोकेशन साझा करना बंद है। आपकी पिछली लोकेशन मिटा दी गई।",
  "Position saved.": "जगह सहेज ली गई।", "Position saved on your phone only (sharing is off).": "जगह सिर्फ़ आपके फ़ोन पर सहेजी गई (साझा करना बंद है)।",
  // compass and turns (used inside directions)
  "north": "उत्तर", "north-east": "उत्तर-पूर्व", "east": "पूर्व", "south-east": "दक्षिण-पूर्व", "south": "दक्षिण",
  "south-west": "दक्षिण-पश्चिम", "west": "पश्चिम", "north-west": "उत्तर-पश्चिम",
  "Turn left": "बाएँ मुड़ें", "Turn right": "दाएँ मुड़ें", "Turn sharp left": "तेज़ बाएँ मुड़ें", "Turn sharp right": "तेज़ दाएँ मुड़ें",
  "Turn around": "पीछे मुड़ें", "Continue straight": "सीधे चलते रहें", "your position": "अपनी जगह",
};

let dict = { ...UI };
let lang = "en";

export function setLanguage(l) { lang = l === "hi" ? "hi" : "en"; document.documentElement.lang = lang; }
export function language() { return lang; }
// the Hindi for this text whatever language is showing ("" if there is none): search finds a place by either name
export const hindi = (s) => dict[s] || "";
export function addTranslations(t) { if (t) dict = { ...dict, ...t }; }

const strip = (s) => s.replace(/^the /, "");

// a single text, with patterns for sentences that carry names, numbers or times
export function tr(text) {
  if (lang !== "hi" || !text) return text;
  const s = text.replace(/\s+/g, " ").trim();          // texts written across several lines still match
  if (!s) return text;
  const lead = /^\s/.test(text) ? " " : "", tail = /\s$/.test(text) ? " " : "";
  if (dict[s]) return lead + dict[s] + tail;
  for (const [re, fn] of PATTERNS) {
    const m = s.match(re);
    if (m) return lead + fn(m) + tail;
  }
  return text;
}
const t = (s) => (dict[s.trim()] || tr(s));   // part of a sentence

const PATTERNS = [
  [/^Welcome to (.+)$/, (m) => `${t(m[1])} में आपका स्वागत है`],
  [/^(.*\.) Everything works on the site's own Wi-Fi, with no internet\.$/,
    (m) => `${t(m[1])} सब कुछ साइट के अपने वाई-फ़ाई पर, बिना इंटरनेट के चलता है।`],
  [/^Open (.+) · works without internet$/, (m) => `खुला ${m[1]} · बिना इंटरनेट के चलता है`],
  [/^(.+) with your screen brightness up\.$/, (m) => `${t(m[1])} (स्क्रीन की रोशनी बढ़ाकर)।`],
  [/^Show this at (.+?)(\.)?$/, (m) => `इसे ${t(m[1])} पर दिखाएँ${m[2] ? "।" : ""}`],
  [/^Open ([\d:.–-]+)$/, (m) => `खुला ${m[1]}`],
  [/^Estimates from visitors who share their location\. Updated (\S+)\.$/,
    (m) => `उन आगंतुकों से अनुमान जो अपनी लोकेशन साझा करते हैं। अपडेट: ${m[1]}।`],
  [/^Around (.+): close by$/, (m) => `${t(m[1])} के आसपास: पास में`],
  [/^Around (.+)$/, (m) => `${t(m[1])} के आसपास`],
  [/^(.+) area$/, (m) => `${t(m[1])} क्षेत्र`],
  [/^Try (.+) first\.$/, (m) => `पहले ${t(m[1])} जाएँ।`],
  [/^Goes through (.+), which is crowded\. Tick “Avoid crowded areas” for a quieter way\.$/,
    (m) => `${m[1].split(", ").map(t).join(", ")} से होकर जाता है, जहाँ भीड़ है। शांत रास्ते के लिए “भीड़ वाली जगहों से बचें” चुनें।`],
  [/^Got it: you're at (.+)\.$/, (m) => `ठीक है: आप ${t(m[1])} में हैं।`],
  [/^Have some time\? Here are places worth a visit around (.+)\.$/, (m) => `थोड़ा समय है? ${t(m[1])} के आसपास देखने लायक जगहें ये हैं।`],
  [/^We hope you enjoyed (.+)\.$/, (m) => `उम्मीद है आपको ${t(m[1])} अच्छा लगा।`],
  [/^Scanned from the plaque\. Your position at (.+) helps the site manage crowds\.$/,
    (m) => `पट्टिका से स्कैन किया। ${t(m[1])} पर आपकी जगह से साइट को भीड़ संभालने में मदद मिलती है।`],
  [/^Explore (.+)$/, (m) => `${t(m[1])} घूमें`],
  [/^(.+)'s product: (.+)$/, (m) => `${t(m[1])} का उत्पाद: ${t(m[2])}`],
  [/^Details from public sources, checked (\S+)\. Hours change by season: check before you go\.$/,
    (m) => `जानकारी सार्वजनिक स्रोतों से, ${m[1]} को जाँची गई। समय मौसम के साथ बदलता है: जाने से पहले पता कर लें।`],
  [/^Nearest first, from you \(straight-line distance\)\.$/, () => "सबसे पास वाली पहले, आपसे (सीधी दूरी)।"],
  [/^Nearest first, from (.+) \(straight-line distance\)\.$/, (m) => `सबसे पास वाली पहले, ${t(m[1])} से (सीधी दूरी)।`],
  [/^≈ under 1 km$/, () => "≈ 1 किमी से कम"], [/^≈ ([\d.]+) km$/, (m) => `≈ ${m[1]} किमी`],
  [/^Zone (\w+) · (.+)$/, (m) => `ज़ोन ${m[1]} · ${t(m[2])}`],
  [/^Zone (\w+): (\w+)( · .*)?$/, (m) => `ज़ोन ${m[1]}: ${t(m[2])}${m[3] ? " · " + m[3].slice(3).split(" · ").map(t).join(" · ") : ""}`],
  [/^· about (\d+)% full$/, (m) => `· लगभग ${m[1]}% भरा`],
  [/^(\d+)\. (.+)$/, (m) => `${m[1]}. ${t(m[2])}`],
  [/^🕒 (.+)$/, (m) => `🕒 ${t(m[1])}`], [/^🎟 (.+)$/, (m) => `🎟 ${t(m[1])}`],
  [/^from visitors who chose to share their location anonymously\. Updated (\S+)\.$/,
    (m) => `हैं, उन आगंतुकों से जिन्होंने अपनी लोकेशन गुमनाम रूप से साझा की। अपडेट: ${m[1]}।`],
  [/^Helps everyone avoid crowds\. Only a rough position on the (.+) map is sent, never your name or number\.$/,
    (m) => `इससे सब भीड़ से बच पाते हैं। ${t(m[1])} के नक्शे पर सिर्फ़ अनुमानित जगह भेजी जाती है, आपका नाम या नंबर कभी नहीं।`],
  [/^Dark circles are (.+?)(, blue circles are facilities)?\. Zone colours show how busy each area is\.$/,
    (m) => `गहरे घेरे ${t(m[1])} हैं${m[2] ? ", नीले घेरे सुविधाएँ" : ""}। ज़ोन के रंग बताते हैं कि हर जगह कितनी भीड़ है।`],
  [/^(\d+) min walk$/, (m) => `${m[1]} मिनट पैदल`],
  [/^· about (\d+) m · (\d+) steps?$/, (m) => `· लगभग ${m[1]} मी · ${m[2]} चरण`],
  [/^· (\d+) m$/, (m) => `· ${m[1]} मी`], [/^(\d+) m$/, (m) => `${m[1]} मी`],
  [/^Step (\d+) of (\d+)$/, (m) => `चरण ${m[1]} / ${m[2]}`],
  [/^Last reading (\S+) · accurate to about$/, (m) => `आख़िरी रीडिंग ${m[1]} · सटीकता लगभग`],
  [/^GPS is too vague right now \(worse than (\d+) m\), so it isn't used\.$/,
    (m) => `GPS अभी बहुत अस्पष्ट है (${m[1]} मी से ज़्यादा), इसलिए इस्तेमाल नहीं हो रहा।`],
  // directions (from route.js)
  [/^From (.+), head ([a-z-]+) towards (.+)\.$/, (m) => `${t(strip(m[1]))} से ${t(m[2])} दिशा में ${t(strip(m[3]))} की ओर चलें।`],
  [/^(Turn [a-z ]+|Continue straight) at (.+?)(?: \(by the (.+)\))?, towards (.+)\.$/,
    (m) => `${t(strip(m[2]))} पर ${t(m[1])}${m[3] ? ` (${t(m[3])} के पास)` : ""}, ${t(strip(m[4]))} की ओर।`],
  [/^Arrive at (.+)\.$/, (m) => `${t(strip(m[1]))} पहुँचें।`],
  [/^You're already at (.+)\.$/, (m) => `आप पहले से ${t(strip(m[1]))} पर हैं।`],
  // crowd advice, one-way, emergency
  [/^🧭 (.+) is crowded right now\.$/, (m) => `🧭 ${m[1].split(", ").map(t).join(", ")} में अभी भीड़ है।`],
  [/^Visit Zone (\w+) \((.+)\) first\.$/, (m) => `पहले ज़ोन ${m[1]} (${t(m[2])}) जाएँ।`],
  [/^is in place: (.+)\. Directions follow it\.$/,
    (m) => `लागू है: ${m[1].split("; ").map((p) => p.split(" → ").map((x) => t(x)).join(" → ")).join("; ")}। रास्ते इसी के अनुसार हैं।`],
  [/^Exits?:$/, () => "निकास:"], [/^\. Don't run; help others if you can\.$/, () => "। दौड़ें नहीं; हो सके तो दूसरों की मदद करें।"],
  [/^Couldn't reach the site server\. Check you're on (.+)\.$/, (m) => `साइट सर्वर से संपर्क नहीं हो पाया। देखें कि आप ${t(m[1])} पर हैं।`],
  [/^Got it: you're in Zone (\w+)\.$/, (m) => `ठीक है: आप ज़ोन ${m[1]} में हैं।`],
  // general rules last, so the specific ones above win
  [/^(.+):$/, (m) => (dict[m[1]] ? `${dict[m[1]]}:` : m[0])],
  [/^· (.+)$/, (m) => `· ${t(m[1])}`],
];

addTranslations({
  "Guide": "गाइड", "Search": "खोजें", "It's quieter there.": "वहाँ भीड़ कम है।", "It's quiet everywhere right now.": "अभी हर जगह शांति है।",
  "Mark where I am": "मैं कहाँ हूँ, दिखाएँ", "Entrance and exit": "प्रवेश और निकास", "Exit only": "केवल निकास", "Entrance only": "केवल प्रवेश",
  "Nothing here with that name.": "इस नाम की कोई जगह यहाँ नहीं है।", "Listen": "सुनें", "Stop": "रोकें", "You're here": "आप यहीं हैं", "My position": "मेरी जगह",
  "is in place. This route follows it.": "लागू है। यह रास्ता उसी के अनुसार है।", "End directions": "रास्ता बंद करें", "Back": "पीछे",
  "No sign-up. We never ask your name.": "कोई साइन-अप नहीं। हम कभी आपका नाम नहीं पूछते।", "Date": "तारीख़",
  "Tap the code to make it bigger. If the scanner can't read it, staff can type the pass number.":
    "कोड को बड़ा करने के लिए उस पर टैप करें। अगर स्कैनर इसे न पढ़ पाए, तो स्टाफ़ पास नंबर टाइप कर सकता है।",
  "Show the code full screen": "कोड पूरी स्क्रीन पर दिखाएँ", "Near me": "मेरे पास", "Must visit": "ज़रूर देखें", "Directions": "रास्ता",
  "Hours": "समय", "Price": "कीमत", "Address": "पता", "Updated": "अपडेट", "Shopping": "ख़रीदारी", "Stay": "ठहरना", "Transport": "परिवहन",
  "Bring a fort into your room": "एक किला अपने कमरे में लाएँ", "Watch a ruin restore on camera": "कैमरे पर खंडहर को फिर से बनते देखें",
  "See the fort as it once was": "किले को पहले जैसा देखें", "Point your phone at a marked ruin": "फ़ोन को निशान वाले खंडहर की ओर करें",
  "Point your phone at a marked ruin and the app shows it fully restored, right where it stood.":
    "फ़ोन को निशान वाले खंडहर की ओर करें और ऐप उसे उसी जगह पूरा बना हुआ दिखाएगा।",
  "Show my position": "मेरी जगह दिखाएँ", "Zoom in": "बड़ा करें", "Zoom out": "छोटा करें", "Cancel": "रद्द करें",
  "Tap where you are on the map.": "नक्शे पर वहाँ टैप करें जहाँ आप हैं।", "Show more or less": "ज़्यादा या कम दिखाएँ",
  "Tap where you are on the map to see the way out.": "बाहर का रास्ता देखने के लिए नक्शे पर वहाँ टैप करें जहाँ आप हैं।",
});

PATTERNS.unshift(
  [/^(\d+) min$/, (m) => `${m[1]} मिनट`],
  [/^(\d+) m to (.+)$/, (m) => `${t(m[2])} तक ${m[1]} मी`],
  [/^Back to directions to (.+)$/, (m) => `${t(m[1])} के रास्ते पर वापस`],
  [/^This way goes through (.+), which is crowded\.$/, (m) => `यह रास्ता ${m[1].split(", ").map(t).join(", ")} से होकर जाता है, जहाँ भीड़ है।`],
  [/^Around (.+): close by$/, (m) => `${t(m[1])} के आसपास: पास में`],
);

// the three stages of a visit, the city guide and the place picker
addTranslations({
  "Show": "दिखाएँ", "Get it": "लें", "One tap, no sign-up.": "एक टैप, कोई साइन-अप नहीं।", "Worth a visit nearby": "पास में देखने लायक",
  "Where to buy it": "कहाँ से ख़रीदें", "More crafts": "और शिल्प", "See it in AR": "AR में देखें", "All": "सभी", "Kind of place": "जगह का प्रकार",
  "Nearest:": "सबसे पास:", "Nearest to you": "आपके सबसे पास", "Then the nearest places come first.": "फिर सबसे पास की जगहें पहले दिखेंगी।",
  "Way out": "बाहर का रास्ता", "Go next": "अब यहाँ जाएँ", "Not now": "अभी नहीं", "Also close by": "ये भी पास में हैं", "Hungry?": "भूख लगी है?",
  "Coming back?": "फिर आ रहे हैं?", "Get a new pass": "नया पास लें", "Close to here": "इसके पास", "Not found": "नहीं मिला", "Exits": "निकास",
  "Best in the morning": "सुबह सबसे अच्छा", "Best in the evening": "शाम को सबसे अच्छा", "Recent": "हाल की", "By area": "क्षेत्र के अनुसार",
  "Nothing of this kind here.": "यहाँ इस तरह की कोई जगह नहीं है।", "Jawahar Kala Kendra": "जवाहर कला केंद्र", "Birla Mandir": "बिड़ला मंदिर", "Rajasthali": "राजस्थली",
  "Photos: Wikimedia Commons contributors. Map data © OpenStreetMap contributors.": "फ़ोटो: विकिमीडिया कॉमन्स योगदानकर्ता। नक्शे का डेटा © OpenStreetMap योगदानकर्ता।",
  "Inside the fort": "किले के अंदर", "Cloakroom": "सामान घर", "is in place. This route follows it.": "लागू है। यह रास्ता उसी के अनुसार है।",
});
addTranslations({
  "Start": "शुरू करें", "Open AR viewer": "AR व्यूअर खोलें", "Rebuild the curved wall": "गोल दीवार फिर से बनाएँ", "Hold up your phone and watch it build itself in the real room.": "फ़ोन उठाएँ और इसे असली कमरे में बनते देखें।", "Best route": "सबसे अच्छा रास्ता", "Continue": "जारी रखें", "Choose a place instead": "अपनी पसंद की जगह चुनें", "Crowd overview": "भीड़ का हाल", "Tap to see every area": "हर क्षेत्र देखने के लिए टैप करें",
  "Digital reconstruction": "डिजिटल पुनर्निर्माण", "See the path on camera": "कैमरे में रास्ता देखें", "Recommended way to explore": "घूमने का सुझाया गया तरीका", "Show the stop": "पड़ाव देखें", "Map of the route": "रास्ते का नक्शा", "Quick filters": "झटपट फ़िल्टर", "More": "और", "More AR": "और AR", "Rooms": "कमरे", "Hold up your phone. It rises from the floor in the real room.": "अपना फ़ोन उठाएँ। दीवार असली कमरे में फ़र्श से उठेगी।", "See how the ruins looked when they were new.": "देखें कि खंडहर नए होने पर कैसे दिखते थे।", "See it": "देखें", "See a ruined fort rebuilt": "खंडहर किले को फिर से बनते देखें",
  "Broken walls rise again on your screen, right where they stood.": "टूटी दीवारें आपकी स्क्रीन पर, अपनी ही जगह पर फिर से खड़ी होती हैं।", "Try it where you are": "यहीं आज़माएँ", "Start Digital reconstruction": "AR पुनर्निर्माण शुरू करें",
  "Stand a 3D fort on your floor or table and walk around it": "अपने फ़र्श या मेज़ पर 3D किला रखें और उसके चारों ओर घूमें", "Restore a ruin on camera": "कैमरे पर खंडहर को फिर से बनाएँ", "Watch a model ruin rebuild itself in your camera view": "अपने कैमरे में एक मॉडल खंडहर को फिर से बनते देखें",
  "Next stop": "अगला पड़ाव", "Finish": "समाप्त", "Last stop": "आख़िरी पड़ाव", "You've seen the whole route.": "आपने पूरा रास्ता देख लिया।", "Places to visit": "घूमने की जगहें", "Show the way on camera": "कैमरे पर रास्ता दिखाएँ", "Search places or crafts": "जगह, शिल्प, खाना खोजें",
  "Filter": "फ़िल्टर", "Craft": "शिल्प", "Crafts and shops": "शिल्प और दुकानें", "Nature": "प्रकृति", "Must visit only": "सिर्फ़ ज़रूर देखने लायक", "Sort by": "क्रम", "Nearest to this site": "इस जगह के सबसे पास", "Nearest to me": "मेरे सबसे पास", "Must visit first": "ज़रूर देखने लायक पहले",
  "Clear all": "सब हटाएँ", "No places match": "कोई जगह नहीं मिली", "Nothing matches. Try fewer filters or another word.": "कुछ नहीं मिला। कम फ़िल्टर या कोई और शब्द आज़माएँ।", "1 place": "1 जगह", "Gate code": "गेट कोड",
  "Tap the code to make it bigger. If the scanner can't read it, staff can type the gate code.": "कोड को बड़ा करने के लिए टैप करें। अगर स्कैनर इसे न पढ़ पाए, तो स्टाफ़ गेट कोड टाइप कर सकता है।",
  "Your position isn't known, so this is measured from the site.": "आपकी जगह पता नहीं है, इसलिए दूरी इस स्थल से नापी गई है।",
});
const names = (s) => s.split(", ").map(t).join(", ");
PATTERNS.unshift(
  [/^Closed now\. Open (\S+) to (\S+)\.$/, (m) => `अभी बंद है। समय: ${m[1]} से ${m[2]}।`],
  [/^Open (\S+) to (\S+)\. (.+)\.$/, (m) => `समय: ${m[1]} से ${m[2]}। ${t(m[3])}।`],
  [/^Crowded in (.+)$/, (m) => `${names(m[1])} में भीड़`], [/^Busy in (.+)$/, (m) => `${names(m[1])} व्यस्त`],
  [/^(.+) (?:is|are) crowded\. Try (.+) first\.$/, (m) => `${names(m[1])} में भीड़ है। पहले ${t(m[2])} जाएँ।`],
  [/^(.+) (?:is|are) crowded\.$/, (m) => `${names(m[1])} में भीड़ है।`], [/^(.+) (?:is|are) busy\.$/, (m) => `${names(m[1])} व्यस्त है।`],
  [/^Try (.+) first\.$/, (m) => `पहले ${t(m[1])} जाएँ।`],
  [/^(.+) is quiet, (\d+) min away\.$/, (m) => `${t(m[1])} में शांति है, ${m[2]} मिनट दूर।`], [/^(.+) is quiet\.$/, (m) => `${t(m[1])} में शांति है।`],
  [/^(\d+) m away$/, (m) => `${m[1]} मी दूर`], [/^([\d.]+) km away$/, (m) => `${m[1]} किमी दूर`],
  [/^([\d.]+) (k?m) from (.+)$/, (m) => `${t(m[3])} से ${m[1]} ${m[2] === "km" ? "किमी" : "मी"}`],
  [/^(\d+) min walk$/, (m) => `${m[1]} मिनट पैदल`], [/^Next: stop (\d+) of (\d+)$/, (m) => `अगला: पड़ाव ${m[1]} / ${m[2]}`], [/^See all (\d+) stops$/, (m) => `सभी ${m[1]} पड़ाव देखें`], [/^Recommended route, stop (\d+) of (\d+)$/, (m) => `सुझाया गया रास्ता, पड़ाव ${m[1]} / ${m[2]}`],
  [/^Then: (.+)$/, (m) => `फिर: ${t(m[1])}`], [/^Explore (.+)$/, (m) => `${t(m[1])} घूमें`], [/^Show (\d+) places$/, (m) => `${m[1]} जगहें दिखाएँ`], [/^All crafts of (.+)$/, (m) => `${t(m[1])} के सभी शिल्प`],
  [/^Tap to see (\d+) more places$/, (m) => `${m[1]} और जगहें देखने के लिए टैप करें`],
  [/^All (\d+) places$/, (m) => `सभी ${m[1]} जगहें`], [/^Show all (\d+)$/, (m) => `सभी ${m[1]} दिखाएँ`], [/^(\d+) places$/, (m) => `${m[1]} जगहें`],
  [/^Made in (.+)$/, (m) => `${t(m[1])} में बना`], [/^Take home (.+)$/, (m) => `${t(m[1])} साथ ले जाएँ`],
  [/^After your visit: around (.+)$/, (m) => `यात्रा के बाद: ${t(m[1])} के आसपास`], [/^Around (.+)$/, (m) => `${t(m[1])} के आसपास`],
  [/^Updated (\d\d:\d\d)$/, (m) => `अपडेट ${m[1]}`], [/^Go to (.+)$/, (m) => `${t(m[1])} जाएँ`], [/^Nearest first, from (.+)\.$/, (m) => `सबसे पास पहले, ${t(m[1])} से।`],
);

// translate every text in an element (and remember the English, so switching back works)
export function translateTree(root) {
  if (!root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.parentElement?.closest("script,style,code") ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT) });
  const nodes = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) nodes.push(n);
  for (const n of nodes) {
    if (n.__en === undefined) n.__en = n.nodeValue;
    const out = lang === "hi" ? tr(n.__en) : n.__en;
    if (n.nodeValue !== out) n.nodeValue = out;
  }
  root.querySelectorAll?.("[placeholder],[aria-label],[label],[title]").forEach((el) => {
    for (const a of ["placeholder", "aria-label", "label"]) {
      if (!el.hasAttribute(a)) continue;
      const key = "__en_" + a;
      if (el[key] === undefined) el[key] = el.getAttribute(a);
      el.setAttribute(a, lang === "hi" ? tr(el[key]) : el[key]);
    }
  });
}
