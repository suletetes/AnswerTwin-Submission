# Engine v1 • What the evidence means

## 1. Model and assumptions

Each x position contains two independent observations, exactly one from each named series. The multiset of y values in that column is fixed. Only the association between the observed marks and the two names can change. No trend lines, probabilities, conservation rules across weeks or known series ordering are assumed. The question, legend identities, category order, plotting area and scale are fixed across candidates.

For n columns, a mask m from 0 to 2ⁿ−1 reverses the pair at column i if bit i is set. The sample has n=4. Mask 4 swaps week 3 only. The transformation applies to the rendered plot and legend. Keys, reviewer annotations and diagnostic highlights stay outside the learner stimulus. If any fixed contextual text would contradict an alternative, the editor must reject that question family.

For original D, rendered output P and typed question q, collect all masks where P(Dₘ)=P(D). Evaluate q on the underlying candidate data. An exact witness needs two equal outputs and unequal answers. “One answer” refers to that equivalence class only. Different assignments can share the same answer.

## 2. Deterministic reference renderer

Implement one integer rasteriser for both check and published plot. Do not use browser text rasterisation or CSS greyscale filters as the equality oracle. Use a 960 × 640 opaque byte buffer. Reserve x=0–95 and y=561–639 for fixed text and ticks. Plot centres at x=96+floor((2i+1)×832/(2n)), y=552−22v. A point at v=20 sits at y=112. Legend markers at (112,48) and (528,48). Square covers |dx|≤8 and |dy|≤8, disc covers dx²+dy²≤64. White background. Draw light grid behind points. Compare ordered bytes including each legend marker. Draw the shared static text separately with the same validated layout for all masks. Validate text and full frame again at export.

The minimal vertical spacing is 22 px. At radius 8 this leaves five empty pixel rows. For duplicate y values, occlusion, clipping, ambiguous names, marker overlap or a marker disappearing into the background, return unsupported. Use a white background with solid marker fills. Preserve the identical 960 × 640 data raster when scaling for screen and the normal print master. The browser may resample at output. Never imply paper identity from buffer equality. A high-DPI alternative requires rechecking at the emitted resolution.

| Profile | Definition | Example |
|---|---|---|
| RGB reference | Three bytes per pixel, no alpha | #0072B2 and #D62800 differ |
| Grey G1 | floor((299R + 587G + 114B + 500)/1000) | Both sample colours map to 87 |
| Threshold B1 | G1 < 160 becomes 0, otherwise 255 | #004488 and #993300 both become black despite different G1 |
| G1 control | #003366 and #B05A00 | Distinct greys. Human discrimination remains unmeasured |

These are declared mathematical operators on encoded channel values. They are neither calibrated printer models nor medical simulations. Under B1, reject any white foreground on white. Distinguish exact byte equality from warnings about small differences. Never round a small number of pixel differences down to zero.

## 3. Algorithm

1. Validate the table and render the baseline. Swap each column separately and compare its complete raster against the baseline.
2. Set one bit in M for every identical result. Any subset of M is a match, including the unchanged input. There are 2^popcount(M) matches. A completed search reports 2^n assignments covered, even though it rendered only n single swaps plus the baseline.
3. If the requested column can swap, verify that single-bit witness again and return both values in numeric order. Otherwise return the selected series value. The sum always has one answer. A cancelled search has no final matching count.

**Why the optimisation works.** Only pixels in column i change when bit i changes. Those regions do not intersect. A changed pixel in one column cannot be offset by another. This breaks for lines, transparency, occlusion, global auto-layout and anti-aliasing that crosses region boundaries. A future connected-line chart must use a separate renderer and proof.

**Cost.** Full comparisons take O(n x 960 x 640) pixel work. The test oracle enumerates masks independently.

## 4. Reference vectors

Sample input is the ordered pair list [(2,7),(3,8),(4,9),(5,6)]. Series A is the first value. Use one-based weeks in copy and zero-based indices internally.

| Input | Matching assignments | A at week 3 | Total at week 3 | Expected explanation |
|---|---:|---|---|---|
| Sample RGB, squares | 1 | 4 | 13 | Separate colours |
| Sample G1, squares | 16 | 4 or 9 | 13 | Witness 4, alternative pair (9,4) |
| Sample G1, mixed shapes | 1 | 4 | 13 | Distinct markers |
| B1 second palette, squares | 16 | 4 or 9 | 13 | Same black fills |
| G1 control, squares | 1 | 4 | 13 | No exact collision |
| Swap sample baseline at week 3, G1 | 16 | 4 or 9 | 13 | Baseline 9, alternative 4 |
| Eight independent equal-grey columns | 256 | Depends on selected pair | Pair sum | No truncation |
| Duplicate values within a pair | N/A | N/A | N/A | Unsupported layout |

## 5. Evidence record

Compare the actual [original](../demo/premium/v1/evidence/before.json) and [repaired](../demo/premium/v1/evidence/after.json) records. The input object contains the series, categories, values, rendering options and selected indices. The expected object holds the result for both question types. Compare it with a fresh analysis and ignore the save timestamp.
