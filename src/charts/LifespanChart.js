// Lifespan (pedigree timeline) chart: each ancestor as a single lifespan bar
// on one shared calendar, clustered by generation (parents, grandparents,
// great-grandparents, ...), colour-coded by sex to match the other tree
// charts, with small on-bar markers for the birth of a child, marriages, and
// death — using the same event-type colours as the Timeline view
// (schemeSet1) and the app's own sex colours elsewhere.

import {create} from 'd3-selection'
import {scaleTime} from 'd3-scale'
import {axisBottom} from 'd3-axis'
import {zoom as d3zoom, zoomIdentity} from 'd3-zoom'
import {schemeSet1} from 'd3-scale-chromatic'
import {mdiGraveStone, mdiAccountOutline, mdiBabyCarriage, mdiInfinity} from '@mdi/js'
import {formatChartName, getTree, isHoverDevice} from './util.js'
import {chartPalette} from './palette.js'
import {chartNameDisplayFormat, fireEvent} from '../util.js'

const EVENT_COLOR = {
  birth: schemeSet1[0], // matches Timeline's Birth colour
  death: schemeSet1[1], // matches Timeline's Death colour
  marriage: schemeSet1[2], // matches Timeline's Marriage colour
}

// Same neutral background as the person boxes of the other tree charts, so the
// bars read as subtle by default
const BAR_FILL = chartPalette.personBox

const BAR_H = 18
// Extra vertical gap reserved between generation clusters for the divider
// line and headline (e.g. "Parents", "Grandparents").
const HEADER_H = 34
// Gramps default uncertainty for an "about"/estimated date is ±50 years
// total, i.e. 25 years either side of the recorded value.
const APPROX_YEARS = 25
// One-sided fade window used when only a birth or only a death is known at
// all (no date on the other end), per Gramps' own ±50-year convention.
const MISSING_YEARS = 50
const MOBILE_WIDTH = 560

function personDate(person, which) {
  const idx = person?.[`${which}_ref_index`]
  if (idx === undefined || idx === -1) return null
  const event = person?.extended?.events?.[idx]
  const date = event?.date
  if (!date || !date.sortval) return null
  return date
}

// Gramps' own "about" date modifier and "estimated" date quality — the two
// cases David/Simon called out as carrying ±50-year uncertainty by default
// (MOD_ABOUT = 3, QUAL_ESTIMATED = 1 in gramps.gen.lib.date.Date).
function isApprox(date) {
  if (!date) return false
  return (date.modifier ?? 0) === 3 || (date.quality ?? 0) === 1
}

function sortvalToDate(sortval) {
  // sortval is a serial day number (SDN); JS Date needs a year/month/day.
  // Gramps' own SDN epoch matches the proleptic Julian day count offset
  // used across the app's date utilities, so we convert via a fixed
  // Gregorian epoch (SDN 0 = -4713-11-24) rather than re-deriving it here.
  return new Date((sortval - 2440588) * 86400000)
}

function addYears(date, years) {
  const d = new Date(date)
  d.setFullYear(d.getFullYear() + years)
  return d
}

function midDate(a, b) {
  return new Date((a.getTime() + b.getTime()) / 2)
}

// The headline of a generation: 0 is the person the chart is centred on
// ("Central Person", the term Gramps uses for the root of a pedigree chart),
// 1 is "Parents", 2 is "Grandparents", 3 is "Great-grandparents", and later
// generations are numbered. `labels` holds the translated texts.
function generationLabel(gen, labels) {
  if (gen < 0) return null
  return labels.generations[gen] ?? labels.generation(gen)
}

// Collects every ancestor in the tree, along with the direct parent->child
// edges, using the tree's own father/mother links (tree.children[0] is
// always the father, tree.children[1] the mother — see charts/util.js's
// getTree) rather than any positional ordering, so a rendered connector
// always joins the two people it actually represents.
function flattenAncestors(tree) {
  const nodes = []
  const edges = []
  function visit(node) {
    if (!node || !node.person?.handle) return
    nodes.push({person: node.person, depth: node.depth, id: node.id})
    const father = node.children?.[0]
    const mother = node.children?.[1]
    if (father && father.person?.handle) {
      visit(father)
      edges.push({parent: father, child: node})
    }
    if (mother && mother.person?.handle) {
      visit(mother)
      edges.push({parent: mother, child: node})
    }
  }
  visit(tree)
  return {nodes, edges}
}

function appendMdiIcon(parent, path, {x, y, size = 14, color = 'currentColor'}) {
  const svg = parent
    .append('svg')
    .attr('x', x)
    .attr('y', y)
    .attr('width', size)
    .attr('height', size)
    .attr('viewBox', '0 0 24 24')
  svg.append('path').attr('d', path).attr('fill', color)
  return svg
}

function barPath(x0, x1, top, bot, roundRight) {
  const r = Math.min(5, Math.max(1, (x1 - x0) / 2))
  if (roundRight) {
    return `M${x0 + r},${top} H${x1 - r} Q${x1},${top} ${x1},${top + r} V${
      bot - r
    } Q${x1},${bot} ${x1 - r},${bot} H${x0 + r} Q${x0},${bot} ${x0},${
      bot - r
    } V${top + r} Q${x0},${top} ${x0 + r},${top} Z`
  }
  return `M${x0 + r},${top} H${x1} V${bot} H${x0 + r} Q${x0},${bot} ${x0},${
    bot - r
  } V${top + r} Q${x0},${top} ${x0 + r},${top} Z`
}

export function LifespanChart(
  graph,
  {
    grampsId,
    depth = 5,
    familyEvents = {},
    bboxWidth = 900,
    bboxHeight = 600,
    initialZoom = null,
    nameDisplayFormat = chartNameDisplayFormat.surnameThenGiven,
    labels = {generations: [], generation: gen => `Generation ${gen}`},
  } = {}
) {
  const width = Math.max(320, bboxWidth)
  const height = Math.max(320, bboxHeight)
  // On narrow screens the fixed left-hand name gutter leaves almost no room
  // for the bars, so the name/dates move above the bar instead, which gets
  // the full width.
  const isMobile = width < MOBILE_WIDTH
  const MARGIN = {top: 24, right: 30, bottom: 36, left: isMobile ? 10 : 220}
  const LANE_H = isMobile ? 56 : 40

  const {handle} = graph.personByGrampsId(grampsId) ?? {}
  const svg = create('svg')
    .attr('viewBox', [0, 0, width, height])
    .attr('width', width)
    .attr('height', height)
  if (!handle) return svg.node()

  const tree = getTree(graph, handle, depth, false)
  const {nodes, edges} = flattenAncestors(tree)
  if (!nodes.length) return svg.node()

  // Cluster by generation (oldest ancestors at the top, the person
  // themselves at the bottom, matching "parents above their children"),
  // and within a generation keep the father's side before the mother's
  // side (ahnentafel-style ordering, via the tree's own id labels).
  const sortedNodes = [...nodes].sort((a, b) => {
    if (b.depth !== a.depth) return b.depth - a.depth
    if (a.id === b.id) return 0
    return a.id < b.id ? -1 : 1
  })

  const today = new Date()
  const plotLeft = MARGIN.left
  const plotRight = width - MARGIN.right

  let minDate = today
  let maxDate = today
  sortedNodes.forEach(({person}) => {
    const birth = personDate(person, 'birth')
    const death = personDate(person, 'death')
    if (birth) minDate = Math.min(minDate, sortvalToDate(birth.sortval))
    if (death) maxDate = Math.max(maxDate, sortvalToDate(death.sortval))
  })
  minDate = new Date(minDate)
  maxDate = new Date(Math.max(maxDate, today))
  const span = maxDate - minDate || 1
  minDate = new Date(minDate.getTime() - span * 0.03)
  maxDate = new Date(maxDate.getTime() + span * 0.03)

  const x = scaleTime().domain([minDate, maxDate]).range([plotLeft, plotRight])

  const gRoot = svg.append('g')
  const gAxis = gRoot.append('g').attr('class', 'axis')
  const gToday = gRoot.append('g')
  const gEdges = gRoot.append('g')
  const gBars = gRoot.append('g')
  // labels and cluster headers are drawn at a fixed position each frame
  // (not scaled), so they live outside gRoot and don't need a clip-path
  const gLabels = svg.append('g')
  const gHeaders = svg.append('g')

  const laneY = {}
  const clusterHeaders = []
  let y = MARGIN.top
  let prevDepth
  sortedNodes.forEach(node => {
    if (node.depth !== prevDepth) {
      const label = generationLabel(node.depth, labels)
      if (label) {
        clusterHeaders.push({y: y + HEADER_H / 2, label})
        y += HEADER_H
      }
      prevDepth = node.depth
    }
    // On mobile the name/dates sit above the bar within the same (taller)
    // lane, so the bar itself sits toward the bottom of the slot.
    laneY[node.person.handle] = isMobile
      ? y + LANE_H - BAR_H / 2 - 4
      : y + LANE_H / 2
    y += LANE_H
  })
  const totalHeight = y + MARGIN.bottom
  svg.attr('viewBox', [0, 0, width, totalHeight]).attr('height', totalHeight)

  clusterHeaders.forEach(({y: hy, label}) => {
    gHeaders
      .append('line')
      .attr('x1', 8)
      .attr('x2', width - 8)
      .attr('y1', hy)
      .attr('y2', hy)
      .attr('stroke', 'var(--grampsjs-body-font-color-20)')
      .attr('stroke-dasharray', '4,3')
      .attr('stroke-width', 1)
    gHeaders
      .append('text')
      .attr('x', 12)
      .attr('y', hy + 14)
      .attr('font-size', 11)
      .attr('font-weight', 600)
      .attr('letter-spacing', '0.06em')
      .attr('fill', 'var(--grampsjs-body-font-color-50)')
      .text(label.toUpperCase())
  })

  function drawAxis(scale) {
    gAxis.attr('transform', `translate(0,${totalHeight - MARGIN.bottom})`)
    gAxis.call(
      axisBottom(scale)
        .ticks(Math.max(3, Math.floor((plotRight - plotLeft) / 90)))
        .tickSizeOuter(0)
    )
    gAxis
      .selectAll('text')
      .attr('fill', 'var(--grampsjs-body-font-color-60)')
      .attr('font-size', '14px') // matches the Timeline chart's axis
    gAxis.selectAll('line,path').attr('stroke', 'var(--grampsjs-body-font-color-20)')
  }

  function drawFrame(scale) {
    gEdges.selectAll('*').remove()
    gToday.selectAll('*').remove()
    gLabels.selectAll('*').remove()
    // gBars is intentionally NOT cleared here — see the per-person join below.

    const todayX = scale(today)
    if (todayX >= plotLeft && todayX <= plotRight) {
      gToday
        .append('line')
        .attr('x1', todayX)
        .attr('x2', todayX)
        .attr('y1', MARGIN.top - 10)
        .attr('y2', totalHeight - MARGIN.bottom)
        .attr('stroke', 'var(--md-sys-color-primary)')
        .attr('stroke-dasharray', '3,3')
        .attr('opacity', 0.6)
    }

    // parent -> child drop lines, anchored to whichever border of each bar
    // actually faces the other bar so the dashed line never runs through
    // (rather than up to the edge of) either one.
    edges.forEach(({parent, child}) => {
      const birth = personDate(child.person, 'birth')
      if (!birth) return
      const parentY = laneY[parent.person.handle]
      const childY = laneY[child.person.handle]
      if (parentY === undefined || childY === undefined) return
      const cx = scale(sortvalToDate(birth.sortval))
      const y1 = parentY < childY ? parentY + BAR_H / 2 : parentY - BAR_H / 2
      const y2 = childY < parentY ? childY + BAR_H / 2 : childY - BAR_H / 2
      gEdges
        .append('line')
        .attr('x1', cx)
        .attr('x2', cx)
        .attr('y1', y1)
        .attr('y2', y2)
        .attr('stroke', 'var(--grampsjs-body-font-color-30)')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '2,2')
    })

    sortedNodes.forEach(({person}) => {
      const cy = laneY[person.handle]
      const top = cy - BAR_H / 2
      const bot = cy + BAR_H / 2
      const birth = personDate(person, 'birth')
      const death = personDate(person, 'death')
      const alive = person.death_ref_index === -1 || person.death_ref_index === undefined
      const birthDate = birth ? sortvalToDate(birth.sortval) : null
      const deathDate = death ? sortvalToDate(death.sortval) : null
      const color = chartPalette.sex[person.profile?.sex] ?? chartPalette.sex.U

      // Bar extent and uncertainty fades. "fade-in" = becomes visible moving
      // left-to-right (low confidence on the left); "fade-out" = the mirror.
      // See the PR discussion (#1389) for the ±25y/±50y reasoning.
      let x0
      let x1
      const fades = []
      const skipBar = !alive && !birthDate && !deathDate

      if (alive) {
        x0 = scale(birthDate ?? minDate)
        x1 = scale(today)
        if (birthDate && isApprox(birth)) {
          x0 = scale(addYears(birthDate, -APPROX_YEARS))
          fades.push({
            x0,
            x1: scale(addYears(birthDate, APPROX_YEARS)),
            kind: 'in',
          })
        }
      } else if (!birthDate && deathDate) {
        // Only the death is known at all: fade in across the whole bar.
        x1 = scale(deathDate)
        x0 = scale(addYears(deathDate, -MISSING_YEARS))
        fades.push({x0, x1, kind: 'in'})
      } else if (birthDate && !deathDate) {
        // Only the birth is known at all: fade out across the whole bar.
        x0 = scale(birthDate)
        x1 = scale(addYears(birthDate, MISSING_YEARS))
        fades.push({x0, x1, kind: 'out'})
      } else if (birthDate && deathDate) {
        x0 = scale(birthDate)
        x1 = scale(deathDate)
        const birthApprox = isApprox(birth)
        const deathApprox = isApprox(death)
        if (birthApprox && deathApprox) {
          x0 = scale(addYears(birthDate, -APPROX_YEARS))
          x1 = scale(addYears(deathDate, APPROX_YEARS))
          const center = scale(midDate(birthDate, deathDate))
          fades.push({x0, x1: center, kind: 'in'})
          fades.push({x0: center, x1, kind: 'out'})
        } else if (birthApprox) {
          x0 = scale(addYears(birthDate, -APPROX_YEARS))
          fades.push({
            x0,
            x1: scale(addYears(birthDate, APPROX_YEARS)),
            kind: 'in',
          })
        } else if (deathApprox) {
          x1 = scale(addYears(deathDate, APPROX_YEARS))
          fades.push({
            x0: scale(addYears(deathDate, -APPROX_YEARS)),
            x1,
            kind: 'out',
          })
        }
      }

      // name/dates label — above the bar on mobile (full-width bar below),
      // left of the plot area in the two-line form on larger screens
      const nameStr =
        formatChartName(person.profile, nameDisplayFormat) || person.gramps_id
      const yearsStr = `${birthDate ? birthDate.getFullYear() : '?'}–${
        alive ? '' : deathDate ? deathDate.getFullYear() : '?'
      }`
      const label = gLabels.append('g')
      if (isMobile) {
        label
          .append('text')
          .attr('x', 8)
          .attr('y', top - 6)
          .attr('font-size', 12)
          .attr('font-weight', 600)
          .attr('fill', 'var(--grampsjs-body-font-color-90)')
          .text(`${nameStr}  ${yearsStr}`)
      } else {
        label
          .append('text')
          .attr('x', 12)
          .attr('y', cy - 2)
          .attr('font-size', 13)
          .attr('font-weight', 600)
          .attr('fill', 'var(--grampsjs-body-font-color-90)')
          .text(nameStr)
        label
          .append('text')
          .attr('x', 12)
          .attr('y', cy + 12)
          .attr('font-size', 11)
          .attr('fill', 'var(--grampsjs-body-font-color-50)')
          .text(yearsStr)
      }

      if (skipBar) return

      // The bar <path> and its sex-accent <rect> are stable, keyed, reused
      // DOM nodes (never removed+recreated across zoom-driven redraws) —
      // only their attributes are updated in place. Everything else in the
      // group (fades, end/child/marriage markers) is cheap to rebuild every
      // frame and isn't what a drag gesture is usually anchored to.
      // Destroying the exact element a touch/pointer drag started on (as a
      // blanket per-frame redraw used to do) silently ends that gesture
      // after the first move on some browsers — panning only ever advanced
      // by the first ~20px when the drag started on a bar.
      let g = gBars.select(`g[data-handle="${person.handle}"]`)
      if (g.empty()) {
        g = gBars.append('g').attr('data-handle', person.handle)
        g.append('path').attr('class', 'bar')
        g.append('rect').attr('class', 'sex-accent').style('pointer-events', 'none')
      } else {
        g.selectAll('.fade, .end-icon, .end-age, .kid-icon, .kid-age, .marriage-icon').remove()
      }

      g.select('path.bar')
        .attr('d', barPath(x0, x1, top, bot, !alive))
        .attr('fill', BAR_FILL)
        .attr('stroke', 'var(--grampsjs-body-font-color-20)')
        .attr('stroke-width', 1)
        .style('cursor', 'pointer')
        .on('click', function () {
          fireEvent(this, 'pedigree:person-selected', {
            grampsId: person.gramps_id,
          })
        })
        .on('mouseenter', function () {
          if (!isHoverDevice()) return
          fireEvent(window, 'object:preview-show', {
            objectType: 'person',
            grampsId: person.gramps_id,
            anchorRect: this.getBoundingClientRect(),
            chart: true,
          })
        })
        .on('mouseleave', () => {
          if (isHoverDevice()) {
            fireEvent(window, 'object:preview-hide')
          }
        })

      // sex indicator: a single subtle line along the bottom of the bar,
      // rather than colouring the whole bar
      g.select('rect.sex-accent')
        .attr('x', x0 + 2)
        .attr('y', bot - 2.5)
        .attr('width', Math.max(0, x1 - x0 - 4))
        .attr('height', 2.5)
        .attr('rx', 1.25)
        .attr('fill', color)

      fades.forEach(fade => {
        g.append('rect')
          .attr('class', 'fade')
          .attr('x', fade.x0)
          .attr('y', top)
          .attr('width', Math.max(0, fade.x1 - fade.x0))
          .attr('height', BAR_H)
          .attr('fill', `url(#lifespan-fade-${fade.kind})`)
          .style('pointer-events', 'none')
      })

      // end marker: gravestone + age at death, or person + current age
      if (birthDate) {
        const endYear = alive
          ? today.getFullYear()
          : deathDate
            ? deathDate.getFullYear()
            : null
        if (endYear !== null) {
          const age = endYear - birthDate.getFullYear()
          const ageApprox = alive
            ? isApprox(birth)
            : isApprox(birth) || isApprox(death)
          appendMdiIcon(g, alive ? mdiAccountOutline : mdiGraveStone, {
            x: x1 + 5,
            y: cy - 6,
            size: 13,
            color: 'var(--grampsjs-body-font-color-60)',
          }).attr('class', 'end-icon')
          g.append('text')
            .attr('class', 'end-age')
            .attr('x', x1 + 20)
            .attr('y', cy + 4)
            .attr('font-size', 11)
            .attr('fill', 'var(--grampsjs-body-font-color-60)')
            .text((ageApprox ? '~' : '') + age)
        }
      }

      // birth-of-child markers, using each child's own already-fetched birth
      // date, drawn inside the bar itself rather than floating above it
      const kids = sortedNodes.filter(
        n =>
          n.person?.extended?.primary_parent_family?.father_handle ===
            person.handle ||
          n.person?.extended?.primary_parent_family?.mother_handle ===
            person.handle
      )
      kids.forEach(({person: kid}) => {
        const kidBirth = personDate(kid, 'birth')
        if (!kidBirth) return
        const kx = scale(sortvalToDate(kidBirth.sortval))
        if (kx < x0 + 2 || kx > x1 - 2) return
        appendMdiIcon(g, mdiBabyCarriage, {
          x: kx - 11,
          y: cy - 5,
          size: 10,
          color: 'var(--grampsjs-body-font-color-60)',
        }).attr('class', 'kid-icon')
        if (birthDate) {
          const parentAge =
            sortvalToDate(kidBirth.sortval).getFullYear() - birthDate.getFullYear()
          g.append('text')
            .attr('class', 'kid-age')
            .attr('x', kx + 1)
            .attr('y', cy + 3)
            .attr('font-size', 9)
            .attr('fill', 'var(--grampsjs-body-font-color-60)')
            .text(parentAge)
        }
      })

      // marriage marker(s), from the secondary family-events lookup
      ;(person?.extended?.families ?? []).forEach(fam => {
        const marriage = (fam.event_ref_list ?? [])
          .map(ref => familyEvents[ref.ref])
          .find(ev => ev?.type === 'Marriage')
        if (!marriage?.date?.sortval) return
        const mx = scale(sortvalToDate(marriage.date.sortval))
        if (mx < x0 + 2 || mx > x1 - 2) return
        appendMdiIcon(g, mdiInfinity, {
          x: mx - 6,
          y: cy - 6,
          size: 12,
          color: EVENT_COLOR.marriage,
        }).attr('class', 'marriage-icon')
      })
    })
  }

  // Both gradients paint the page background over the bar at varying
  // opacity, so an uncertain stretch visually fades toward invisible rather
  // than just losing its border — "in" becomes visible left-to-right, "out"
  // is the mirror.
  const defs = svg.append('defs')
  const fadeIn = defs.append('linearGradient').attr('id', 'lifespan-fade-in')
  fadeIn
    .append('stop')
    .attr('offset', '0')
    .attr('stop-color', chartPalette.background)
    .attr('stop-opacity', '1')
  fadeIn
    .append('stop')
    .attr('offset', '1')
    .attr('stop-color', chartPalette.background)
    .attr('stop-opacity', '0')
  const fadeOut = defs.append('linearGradient').attr('id', 'lifespan-fade-out')
  fadeOut
    .append('stop')
    .attr('offset', '0')
    .attr('stop-color', chartPalette.background)
    .attr('stop-opacity', '0')
  fadeOut
    .append('stop')
    .attr('offset', '1')
    .attr('stop-color', chartPalette.background)
    .attr('stop-opacity', '1')

  const clip = defs.append('clipPath').attr('id', 'lifespan-clip')
  clip
    .append('rect')
    .attr('x', plotLeft)
    .attr('y', 0)
    .attr('width', plotRight - plotLeft)
    .attr('height', totalHeight)
  gEdges.attr('clip-path', 'url(#lifespan-clip)')
  gBars.attr('clip-path', 'url(#lifespan-clip)')
  gToday.attr('clip-path', 'url(#lifespan-clip)')

  drawAxis(x)
  drawFrame(x)

  const zoomBehavior = d3zoom()
    .scaleExtent([1, 40])
    .translateExtent([
      [plotLeft, 0],
      [plotRight, totalHeight],
    ])
    .extent([
      [plotLeft, 0],
      [plotRight, totalHeight],
    ])
    // Exclude touch entirely: d3-zoom calls preventDefault() on every
    // touchmove for the whole duration of a gesture it has captured,
    // regardless of direction, which would permanently block the native
    // vertical scroll #container relies on for taller-than-viewport trees.
    // There's no way to let d3-zoom own horizontal touch-drags while still
    // letting vertical ones through natively, so on touch devices the time
    // axis is pannable only via pinch... no — via mouse/wheel only for now;
    // native vertical scrolling wins since browsing generations matters
    // more than touch-zooming the axis. Revisit if that trade-off is wrong.
    .filter(event => !event.type.startsWith('touch') && (!event.ctrlKey || event.type === 'wheel') && !event.button)
    .on('zoom', event => {
      const newScale = event.transform.rescaleX(x)
      drawAxis(newScale)
      drawFrame(newScale)
    })

  svg.call(zoomBehavior)
  if (initialZoom) {
    svg.call(zoomBehavior.transform, initialZoom)
  } else {
    svg.node().__zoom = zoomIdentity
  }

  return svg.node()
}
