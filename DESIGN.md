# Meridian design system

Meridian helps service teams follow work from a brief through delivery and client sign-off. Give the next decision and the records behind it the most space. Use the interactive demo for examples. The authenticated overview should always reflect workspace records.

## Surfaces and color

[Global tokens](src/app/globals.css) drive both themes. Use pine for primary actions and selection. Use text and icons alongside status colors. Reserve translucency for overlays where the active layer must stay legible against content below.

| Purpose                 | Token          | Light OKLCH     | Dark OKLCH      |
| ----------------------- | -------------- | --------------- | --------------- |
| Canvas                  | `--background` | 0.995 0.001 185 | 0.165 0.006 185 |
| Rail and quiet sections | `--surface-1`  | 0.973 0.009 180 | 0.145 0.006 185 |
| Records                 | `--surface-2`  | 1 0 0           | 0.195 0.007 185 |
| Selection and controls  | `--surface-3`  | 0.965 0.004 185 | 0.23 0.008 185  |
| Primary accent          | `--brand`      | 0.445 0.089 176 | 0.795 0.108 172 |

Use a fine dividing line to group related metrics and a stronger edge or shadow for an active overlay. Reserve contour linework for the public and identity screens. Keep charts, labels and editing surfaces clear.

## Type and layout

- Use Geist for prose and interface labels. Use Geist Mono and tabular figures for project keys, keyboard shortcuts, time and monetary values. Keep labels readable when values grow.
- Prefer 4px corners on tiny tags, 8px on controls and 12px on larger surfaces. Let content wrap before it collides. Confine horizontal scrolling to wide tables and boards.
- On phones, place quick actions in the bottom navigation. Maintain 44px touch targets, visible keyboard focus and clearance above the safe area.
- In a schedule, show dates on a common scale. Include a list view for exact information and projects without dates. Never invent trends for the overview.

## Motion and accessibility

- The landing page uses GSAP SplitText and ScrollTrigger. Lenis runs on fine pointers when motion is enabled. Leave keyboard navigation and touch scrolling native. The sample tour starts on request.
- Use [motion tokens](src/components/motion/tokens.ts) for the workspace. Fast, base and slow transitions take 120, 180 and 280 ms with an ease-out curve of `cubic-bezier(0.22, 1, 0.36, 1)`. Keep search and keyboard actions immediately available.
- Use local feedback for selection, status changes and completed actions. Keep GSAP, Lenis and 3D renderers out of authenticated views. Respect reduced motion and preserve access to all content with effects disabled.
- Reserve space with a skeleton during loading. Give empty views a permitted next step. Keep valid records visible if part of a response fails validation. Describe how to retry or reload after a failure.
