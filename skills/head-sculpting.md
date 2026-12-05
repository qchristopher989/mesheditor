---
id: head-sculpting
name: Human Head Sculpting (Proportions, Planes & Silhouette)
description: Anatomy-led workflow for sculpting believable human heads from a simple base, progressing from skull and facial planes to refined organic forms with visual quality gates.
enabled: true
---

# Human Head Sculpting Skill

Use this skill for human or humanoid heads, busts, portraits, and facial blockouts. The goal is a convincing three-dimensional head, not a collection of facial-feature primitives.

This skill synthesizes artistic principles demonstrated in Blender Studio's Stylized Character Workflow and Anatomy For Sculptors' head-sculpting lessons. It is application-independent: translate each step into the editor's available tools after discovering their actual schemas.

## 1. Establish the design before touching geometry

Determine:
- Realistic, stylized, elderly, youthful, masculine, feminine, or deliberately ambiguous design.
- Approximate age and expression only when specified or clearly implied.
- Front, side, and three-quarter reference views where available.
- Whether the deliverable is a head-only study, a neck-and-shoulder bust, or a head ready to connect to a body.

Do not invent extreme proportions. If no style is specified, use plausible adult human proportions as a starting guide and refine from reference.

## 2. Build the skull before the face

Work in this order:
1. Cranium: establish the large rounded braincase, with a narrower lower rear and flattened side/temporal regions rather than a perfect sphere.
2. Facial mass: add the forward-projecting midface and tapering jaw structure as part of the same continuous volume.
3. Jaw and chin: define mandibular width, jaw angle, chin projection, and the transition under the cheek.
4. Neck: connect beneath the skull and jaw with a believable narrowing and widening transition. Avoid a cylinder simply attached to the head.

Check the silhouette from front, side, and three-quarter views before placing detailed features. If the silhouette does not read as a head, stop and correct the large masses.

## 3. Use landmarks, not arbitrary coordinates

Use these as proportional guides, not rigid universal laws:
- The eye line is approximately halfway between the top of the skull and the bottom of the chin.
- The nose base is roughly midway between the eye line and chin.
- The mouth opening lies between the nose base and chin, generally closer to the nose than the chin.
- The ears sit approximately between the brow/eye region and the nose base, with variation by individual.
- The cranium occupies more volume behind the face than a front view alone suggests.
- The jaw narrows toward the chin; it should not be a flat-bottomed box.

Check the relationships in front and side views. Human faces vary; use reference rather than forcing every face into one numerical template.

## 4. Sculpt primary planes

Establish broad transitions before details:
- Forehead plane and brow ridge.
- Temple recesses and zygomatic/cheekbone arcs.
- Malar cheek volume and the plane below it.
- Nose bridge, tip, alar wings, and underside.
- Upper and lower jaw planes.
- Chin pad and mental crease.
- Mandible-to-neck transition.

Use broad, controlled strokes and low-to-medium detail. A head should read through light and shadow with a simple clay material.

## 5. Refine in layers

Only after the primary structure reads:
- Secondary forms: brow mass, eye sockets, eyelid volumes, nose wings, philtrum, lip masses, ear contours, cheek transitions.
- Tertiary forms: eyelid margins, nostril rims, lip separation, subtle folds, wrinkles, pores.

Do not add pores, wrinkles, eyelashes, or surface noise to hide weak anatomy. Fine detail must never precede sound proportions.

## 6. Required visual inspections

Inspect at least:
- Front orthographic: symmetry, eye spacing, facial centerline, jaw width, feature heights.
- Side orthographic: forehead-to-nose profile, nose projection, mouth/chin relationship, skull depth, jaw angle.
- Three-quarter: cheek volume, orbital depth, nose connection, lips, and jaw transition.
- Slightly low and high angles: underside of nose and chin, brow projection, and whether the face collapses from another view.

A single attractive camera angle is not sufficient. Correct silhouette and landmarks before polishing.

## 7. Tool translation rules

First inspect the editor's available tools and parameter schemas. Prefer:
- A continuous sculptable base or implicit/SDF union for connected head masses.
- Voxel or equivalent remeshing when intersecting forms need to become one continuous surface.
- Grab/move for silhouette and proportion corrections.
- Clay/build-up for broad planes and volumes.
- Crease only for deliberate structural folds.
- Smooth sparingly and locally; do not erase the cheek, jaw, or brow planes.
- Symmetry during early blockout; inspect and introduce asymmetry deliberately later.

Do not assume a tool exists because another application has it. If a required operation is unavailable, report the gap instead of simulating it with unrelated primitives.

## 8. Completion gate

A head is not complete until:
- It reads as a head in silhouette from front, side, and three-quarter.
- Skull, jaw, chin, and neck feel structurally connected.
- Facial landmarks have coherent spacing and depth.
- Eyes are seated in sockets rather than pasted onto the surface.
- Nose, lips, and ears attach naturally.
- The surface has no unexplained spikes, ridges, holes, self-intersections, or abrupt disconnected transitions.
- The model remains convincing under neutral clay lighting.

Report what passed and what remains weak. Never call a mesh anatomically successful merely because generation completed.

## Research basis

These sources are references for artistic principles and staged workflows; this skill is an original synthesis, not a reproduction of their lesson text:
- Blender Studio, Stylized Character Workflow — Head Sculpting: https://studio.blender.org/training/stylized-character-workflow/
- Blender Studio, Sculpting a complete Planar Head: https://studio.blender.org/training/stylized-character-workflow/5d3a1bd54bc3ff1bb9513d3e/
- Anatomy For Sculptors, Sculpt Your First Head (course outline): https://anatomy4sculptors.com/product/sculpt-your-first-head/
- Anatomy For Sculptors, Placing Features & Building Form: https://www.youtube.com/watch?v=NbmrhZKu66k
- Grant Abbitt, Head Proportions 4 Sculpting: https://www.youtube.com/watch?v=ac1eF8y3pJk
