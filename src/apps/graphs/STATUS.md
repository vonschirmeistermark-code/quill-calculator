# Graphs app: work in progress (paused 2 Dec 2026, 19:06 UK)

Paused at Mark's request. Not yet registered in `src/apps/registry.ts`, so main is unaffected.

Done:
- `expr.ts` parser/compiler (implicit ×, √, ², π, ℯ, f1(x) references, `| x>0` domain restrictions, deg/rad), pretty printer (x²+6·x+8)
- `numeric.ts` zero, min/max, intersection, dy/dx, integral, inflection (tests pass: `npx vitest run src/apps/graphs`)
- `format.ts` Float n / Fix n display (Graphs default Float 3)
- `model.ts` page state, function kinds (f, parametric, polar, sequence, inequalities), analysis results, zooms
- `render.ts` canvas drawing (axes + end values, curves, shading, labels, trace/analysis prompts)
- `logic.ts` keys, mouse, menus (Actions, View, Graph Entry/Edit, Window/Zoom, Trace, Analyse Graph, Table, Settings…), own dialogs
- `index.tsx` React view + `graphsApp` AppModule

Next when resumed:
1. Register `graphsApp` in registry.ts (replace placeholderApp("graphs")), run `npx tsc --noEmit`, fix type errors
2. Try it in the browser (npm run dev): entry line, trace, each Analyse Graph tool, zooms, table, dialogs
3. Compare look with photo 2100 (calculator-reference), then open a PR from branch graphs-app
