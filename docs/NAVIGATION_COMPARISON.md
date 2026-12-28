# How others do indoor AR navigation, and what we can use

28 December 2026. "Vendor" means the company's own claim; nobody independent was found to confirm it.

## The pattern

Systems that feel seamless split the work in two:

1. **Where am I?** A picture is matched to a scan of the place. Slow (up to a second or more), but it never drifts.
2. **How did I move since?** The phone's own AR (ARKit on iPhone, ARCore on Android) follows every movement from camera and motion sensors
   together, many times a second. It drifts slowly, and step 1 corrects it.

Step counting is not used to carry a path on its own: it can't see sideways steps, turns of the body, or how long a step was.

## Who does what

| | Finds you by | Follows you by | On an iPhone in Safari? | Notes |
|---|---|---|---|---|
| Google Maps Live View | Pictures against Street View; permanent structure is kept, changing things ignored [1] | ARCore/ARKit in the app | No, app only | Compass can be wrong by up to 180° [1]. Indoors only in selected malls and airports [2] |
| NAVER LABS | One picture against a robot-made map [3] | Camera and motion sensors together; falls back to following objects when matching fails [3] | No, app | |
| MultiSet | Pictures against your own scan | ARKit/ARCore | App or App Clip. "WebXR" does not include Safari on iPhone | 5 cm median (vendor) [4]. Free tier, then by use; no public price [5] |
| 8th Wall engine | Nothing for whole buildings; needs a matcher such as ours | Its own camera tracking, made for phone browsers | Yes [6] | Free to use and host, but the tracking part is closed and no longer developed [7][8] |
| AlvaAR (open source) | - | Camera only, motion sensors still on the to-do list [9] | Not proven on iPhone | |
| QR codes at reference points | Scanning a code | Steps in between | Yes | Works, but codes must be close together, so people keep scanning [10] |
| **Ours** | Pictures against our own scan, on our own server | Following the scan's spots in the picture, corrected about every 2 s; steps only as a stopgap | Yes | 2.5 to 7.5 cm typical when replaying scan film. Not yet measured on a phone |

## Is it because it is a web app on an iPhone?

Partly. Safari on iPhone gives web pages no AR tracking (WebXR), and Apple has announced no plans for it [11]. So a web page has to follow
the movement itself, which will always be less steady than an app using ARKit.

But that doesn't explain "not recognised". Finding the place only needs pictures, and works the same in a browser. Two things on iPhones do
explain it, and both gave exactly that failure when replayed:

| Replayed condition | Before: right / wrong of 15 | Now |
|---|---|---|
| Main lens | 15 / 0 | 15 / 0 |
| Ultra-wide lens | 0 / 7 | 14 / 0 |
| Motion sensors not delivering | 0 / 0 | 0 / 0, but the page now says so |

Web developers report that Safari can hand over the ultra-wide camera, or a combined camera that changes lens by itself [12][13]. Which one your phone
gives is what the live view (**Phones & QR**, *Watch a phone test*) will show.

## What we took over

- Any lens is recognised. The plain main camera is chosen when the phone offers it by name.
- Steps alone never say "you're here"; the page asks instead. A place set by hand is only a start, and the camera overrules it.
- The page says when it isn't sure ("Checking where you are").
- GPS no longer places people on a single floor.
- Every failed look has a reason, and a test can be watched live and recorded.

## If it is still not steady enough on a real iPhone

In this order, each only if the recording shows it is needed:

1. **More scans** of places that aren't recognised, at other times of day.
2. **8th Wall's tracking with our matching.** Stays a web page. Replaces `hold.js`/`track.js` on iPhones.
3. **A small iPhone app or App Clip using ARKit**, with the same server. The steadiest, and the only one that can hide the wall behind people. Needs
   a Mac and an Apple developer account.

## Sources

1. https://research.google/blog/using-global-localization-to-improve-navigation/ (2019)
2. https://www.tomsguide.com/news/google-maps-now-offers-live-ar-directions-indoors-everything-you-need-to-know
3. https://www.naverlabs.com/en/blogDetail?seq=33775 (2019)
4. https://www.multiset.ai/post/vps-mainstream-moment-what-enterprises-should-know (vendor)
5. https://www.multiset.ai/pricing
6. https://8thwall.org/docs/getting-started/requirements
7. https://8thwall.org/docs/engine/license
8. https://8thwall.org/blog/8th-wall-open-source
9. https://github.com/alanross/AlvaAR and https://github.com/Carnaux/AlvaAR
10. https://eprints.gla.ac.uk/278268/1/278268.pdf (read as a search summary only)
11. https://threejsresources.com/webxr/browsers (secondary source; no Apple statement was found)
12. https://bugs.webkit.org/show_bug.cgi?id=253186 (marked fixed; what changed isn't stated)
13. https://bugs.webkit.org/show_bug.cgi?id=262416 (open)
