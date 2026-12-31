import {RelationshipChart} from './RelationshipChart.js'
import {branchHints} from './model/extendedPedigree.js'

// Leave room for the dots marking unexpanded relatives at the chart edges.
const margin = 36

export class NavigatorChart extends RelationshipChart {
  prepare(layout, options) {
    const prepared = super.prepare(layout, options)
    const {xMin, xMax, yMin, yMax} = prepared.bounds
    return {
      ...prepared,
      bounds: {
        xMin: xMin - margin,
        xMax: xMax + margin,
        yMin: yMin - margin,
        yMax: yMax + margin,
      },
    }
  }

  // Selection is independent of the tree root.
  hasShadow() {
    return false
  }

  drawExtras(nodes, options) {
    // Keep the brackets and rings but handle selection in the side panel.
    super.drawExtras(nodes, {...options, interactive: false})
    const people = nodes.filter(node => this.isPerson(node))
    drawBranches(people, options.palette)
    people.selectAll('.navigator-focus, .navigator-outline').remove()
    if (options.interactive) {
      this.drawPersonActions(people, options)
      const markers = nodes
        .filter(node => node.kind === 'family')
        .select('.family-marker')
      setFamilyActions(markers, options)
    }
  }

  drawPersonActions(
    people,
    {selectedHandle, choose, focus, focusLabel = 'Focus on person'}
  ) {
    const {boxWidth, boxHeight} = this.boxSize
    const cards = people.select('.person-card')
    // Keep the outline inside the card transform for compact siblings.
    cards
      .filter(n => n.handle === selectedHandle)
      .append('rect')
      .attr('class', 'navigator-outline')
      .attr('pointer-events', 'none')
      .attr('x', -boxWidth / 2 - 6)
      .attr('y', -boxHeight / 2 - 2)
      .attr('width', boxWidth + 8)
      .attr('height', boxHeight + 4)
      .attr('rx', 10)
      .attr('fill', 'none')
      .attr('stroke', '#bb835d')
      .attr('stroke-width', 2)
      .attr('stroke-dasharray', '5 4')
      .attr('stroke-linecap', 'round')
    people
      .classed('navigator-card', true)
      .classed('navigator-selected', n => n.handle === selectedHandle)
    const button = people
      .filter(node => !this.isRootPerson(node))
      .append('g')
      .attr('class', 'navigator-focus')
      .attr('role', 'button')
      .attr('tabindex', 0)
      .attr('aria-label', focusLabel)
      .attr('transform', n =>
        n.person.navigatorSibling ? 'translate(48,-2)' : 'translate(81,31)'
      )
      .style('cursor', 'pointer')
      .style('filter', 'drop-shadow(0 1px 3px rgba(0,0,0,0.45))')
      .on('pointerdown', event => event.stopPropagation())
      .on('dblclick', event => event.stopPropagation())
      .on('click keydown', (event, node) => {
        if (event.type === 'keydown' && !['Enter', ' '].includes(event.key))
          return
        event.preventDefault()
        event.stopPropagation()
        focus?.(node.person)
      })
    button.append('title').text(focusLabel)
    button.append('circle').attr('r', 10).attr('fill', '#895637')
    button
      .append('circle')
      .attr('r', 4.5)
      .attr('fill', 'none')
      .attr('stroke', 'white')
      .attr('stroke-width', 1.3)
    button.append('circle').attr('r', 1.6).attr('fill', 'white')
    button
      .append('path')
      .attr('d', 'M0,-6.5V-4 M0,4V6.5 M-6.5,0H-4 M4,0H6.5')
      .attr('stroke', 'white')
      .attr('stroke-width', 1.2)
    people.style('cursor', 'pointer')
    people
      .select('.add-person-btn')
      .attr('transform', n =>
        n.person.navigatorSibling ? 'translate(48,-34)' : 'translate(81,-31)'
      )
      .on('dblclick.navigator', event => event.stopPropagation())
    cards.on('mouseenter', null).on('mouseleave', null)
    people
      .on('dblclick.navigator', (event, node) => {
        event.preventDefault()
        event.stopPropagation()
        if (!this.isRootPerson(node)) focus?.(node.person)
      })
      .on('click', (event, node) => {
        if (!event.defaultPrevented) choose?.(node.person)
      })
  }
}

function drawBranches(people, palette) {
  const visible = new Set(people.data().map(n => n.handle))
  const cards = people.select('.person-card')
  cards.attr('transform', node =>
    node.person.navigatorSibling ? 'translate(0,-18) scale(0.6)' : null
  )
  people.selectAll('.branch-hint').remove()
  const hints = new Map(
    people.data().map(n => [n.handle, branchHints(n.person, visible)])
  )

  for (const [type, angle, x, y] of [
    ['partner', 0, 95, 0],
    ['children', 90, 0, 45],
    ['parents', -90, 0, -45],
  ]) {
    const marks = people
      .filter(n => hints.get(n.handle)[type])
      .append('g')
      .attr('class', `branch-hint branch-${type}`)
      .attr('pointer-events', 'none')
      .attr('transform', n => {
        const compact = n.person.navigatorSibling
        const scale = compact ? 0.6 : 1
        return `translate(${x * scale},${
          y * scale - (compact ? 18 : 0)
        }) rotate(${angle}) scale(${scale})`
      })
    marks
      .append('path')
      .attr('d', 'M0,0H11')
      .attr('stroke', palette.link)
      .attr('stroke-width', 1.8)
    marks
      .append('circle')
      .attr('cx', 12)
      .attr('r', 3)
      .attr('fill', palette.link)
  }
}

function setFamilyActions(markers, {palette, selectedFamily, chooseFamily}) {
  markers
    .filter(node => node.family?.gramps_id)
    .select('.family-chip')
    .attr('aria-pressed', node => String(node.family.handle === selectedFamily))
    .attr('role', 'button')
    .attr('tabindex', 0)
    .attr('aria-label', node => node.family.gramps_id)
    .style('cursor', 'pointer')
    .attr('stroke', node =>
      node.family.handle === selectedFamily ? '#bb835d' : palette.familyMarker
    )
    .attr('stroke-width', node =>
      node.family.handle === selectedFamily ? 3 : 1.5
    )
    .on('dblclick', event => event.stopPropagation())
    .on('click keydown', (event, node) => {
      if (event.type === 'keydown' && !['Enter', ' '].includes(event.key))
        return
      event.preventDefault()
      event.stopPropagation()
      chooseFamily?.(node.family)
    })
}
