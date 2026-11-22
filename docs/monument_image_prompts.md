# Heritage Fort: Monument Image Prompts (Google Flow), version 2

Version 1 was blocked by Flow ("This generation might violate our policies").

**What changed**
- **Removed the "no …" list:** "no watermark" and "no logos" are the most likely trigger, because they can look like a request to remove a watermark.
- **Removed weapon and conflict words:** cannon, spikes, war, guards.
- **Shorter, simpler prompts.**
- **M06 renamed:** *Cannon Point* is now **Valley Viewpoint** in `data/demo_fort.json`, with a new story about a festival bell.

## How to use

1. **Test first, without a reference image.** Run **M08** on its own with nothing attached.
   - If it works, the wording was the problem. Carry on with the rest.
   - If it's still blocked, try one more prompt without the style line. If that's blocked too, tell Claude what happens.
2. **Add the reference image after the test works.** Attach the fort image (R1) with **+** to match the style.
   - If prompts work alone but fail with the image attached, the image is the trigger (for example, it has people in it).
   - Try the bird's-eye image instead, or skip the reference image.
3. **Settings:** 4:3 landscape (or 16:9), 1 output.
4. **Save** each result to `demo/web/shared/images/monuments/` with the file name shown.

**Style line (add at the end of every prompt):**
`Photorealistic travel photo, Rajasthani sandstone architecture, warm golden afternoon light, calm and empty.`

| ID | File name | Prompt |
|---|---|---|
| M01 | `M01_sun_gate.jpg` | Create an image: a tall pointed sandstone archway forming the main entrance of an old hill fort, a carved sun motif above the arch, large carved wooden doors standing open, stone steps leading up. |
| M02 | `M02_hall_of_public_audience.jpg` | Create an image: an open-sided sandstone hall with long rows of carved pillars and a flat roof, a raised stone platform at the far end, sunlight falling between the pillars onto a smooth stone floor. |
| M03 | `M03_mirror_pavilion.jpg` | Create an image: the inside of a small palace room where the walls and domed ceiling are decorated with thousands of tiny mirror pieces set in white plaster in flower patterns, sparkling in warm lamp light. |
| M04 | `M04_carved_pillar_court.jpg` | Create an image: a courtyard lined with richly carved sandstone pillars decorated with flowers, birds and dancing figures, close enough to see fine carving details, long soft shadows. |
| M05 | `M05_north_bastion.jpg` | Create an image: a large rounded sandstone tower at the corner of old fort walls on a rocky hilltop, with a winding road in the valley far below. |
| M06 | `M06_valley_viewpoint.jpg` | Create an image: a raised stone terrace on top of old fort walls overlooking a wide green valley, a large bronze bell hanging from a carved stone frame, hills on the horizon. |
| M07 | `M07_watchtower_walk.jpg` | Create an image: a narrow stone walkway along the top of a long fort wall, with small square towers spaced along it, stretching into the distance. |
| M08 | `M08_garden_pavilion.jpg` | Create an image: a small domed sandstone pavilion with slender pillars, in the middle of a formal garden with flower beds and narrow stone water channels. |
| M09 | `M09_old_stepwell.jpg` | Create an image: an ancient stepwell seen from the top edge, geometric flights of stone steps going down in criss-cross patterns to calm green water, carved arches on the side walls. |
| M10 | `M10_fountain_terrace.jpg` | Create an image: a garden terrace with a row of small stone fountains spraying gently into a long shallow pool, carved stone edges, plants around it. |

**Bird's-eye map image:** save it as `demo/web/shared/map/fort_birdseye.jpg`.
