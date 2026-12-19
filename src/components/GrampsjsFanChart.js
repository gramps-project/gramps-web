import {html} from 'lit'

import {FanChart, lifeYears} from '../charts/FanChart.js'
import {layoutFan} from '../charts/layout/fanLayout.js'
import {chartTransitionDuration, formatChartName} from '../charts/util.js'
import {menuSelectionHandler} from '../util.js'
import {GrampsjsChartBase} from './GrampsjsChartBase.js'
import {rootRelatives} from './GrampsjsChartRelativesMenu.js'

// Properties that change the layout of the chart
const layoutProperties = ['data', 'grampsId', 'depth', 'family', '_familyIndex']

class GrampsjsFanChart extends GrampsjsChartBase {
  static get properties() {
    return {
      grampsId: {type: String},
      depth: {type: Number},
      family: {type: Boolean},
      color: {type: String},
      nameDisplayFormat: {type: String},
      // The family of the root person shown in the half circle mode
      _familyIndex: {state: true},
    }
  }

  constructor() {
    super()
    this.grampsId = ''
    this.depth = 5
    this.family = false
    this.color = ''
    this._familyIndex = 0
    this._chart = new FanChart()
  }

  render() {
    return html`
      <div
        @pedigree:show-children="${this._openMenu}"
        @pedigree:show-families="${this._openFamiliesMenu}"
        style="position:relative;"
      >
        <div id="container"></div>
        <grampsjs-chart-relatives-menu
          id="relatives-menu"
          .relatives=${this._children()}
          nameDisplayFormat=${this.nameDisplayFormat}
          .appState=${this.appState}
        ></grampsjs-chart-relatives-menu>
        ${this._renderFamiliesMenu()}
      </div>
    `
  }

  // The menu of the families of the root person, by their partner
  _renderFamiliesMenu() {
    const {handle} = this._graph.personByGrampsId(this.grampsId) ?? {}
    if (!this.family || !handle) {
      return ''
    }
    const families = this._graph.partnerFamilies(handle)
    const shown = families.indexOf(this._layout?.family)
    // The partner's handle, and their person once fetched
    const partners = families.map(family => {
      const partner =
        family.father_handle === handle
          ? family.mother_handle
          : family.father_handle
      return {partner, person: partner && this._graph.person(partner)}
    })
    return html`
      <md-menu
        id="families-menu"
        positioning="fixed"
        @close-menu=${menuSelectionHandler(item => {
          this._familyIndex = Number(item.dataset.index)
        })}
      >
        ${partners.map(
          ({partner, person}, i) => html`
            <md-menu-item data-index="${i}" ?selected=${i === shown}>
              <div slot="headline">
                ${person
                  ? formatChartName(person.profile, this.nameDisplayFormat)
                  : partner
                  ? ''
                  : this._('Unknown')}
              </div>
              <div slot="supporting-text">${lifeYears(person?.profile)}</div>
            </md-menu-item>
          `
        )}
      </md-menu>
    `
  }

  firstUpdated() {
    super.firstUpdated()
    this.renderRoot.getElementById('container').append(this._chart.node)
  }

  willUpdate(changed) {
    super.willUpdate(changed)
    if (!layoutProperties.some(name => changed.has(name))) {
      return
    }
    // Another root person starts with their first family
    if (changed.has('grampsId') && !changed.has('_familyIndex')) {
      this._familyIndex = 0
    }
    // A selected person who is not in the data yet is still being fetched, so
    // the current chart stays until new data arrives. If the new data does not
    // contain them either, the chart is cleared.
    const {handle} = this._graph.personByGrampsId(this.grampsId) ?? {}
    if (handle) {
      this._layout = layoutFan(this._graph, handle, {
        depth: this.depth,
        family: this.family,
        familyIndex: this._familyIndex,
      })
    } else if (changed.has('data')) {
      this._layout = null
    }
  }

  updated() {
    if (!this._layout) {
      this._chart.clear()
      return
    }
    this._chart.update(this._layout, this.chartOptions())
  }

  chartOptions() {
    return {
      color: this.color || 'default',
      nameDisplayFormat: this.nameDisplayFormat,
      otherLabel: this._('Other'),
      // The half circle mode shows the children itself, and the menu only in
      // a tab beside them when they do not all fit
      childrenButton:
        this._children().length > 0 &&
        (!this.family || Boolean(this._layout?.more)),
      familiesButton:
        this.family &&
        this._graph.partnerFamilies(this._layout.nodes[0].handle).length > 1,
      years: this.family,
      childrenLabel: this._('Children'),
      familiesLabel: this._('Families'),
      unknownLabel: this._('Unknown'),
      duration: chartTransitionDuration(),
      bboxWidth: this.containerWidth,
      bboxHeight: this.containerHeight,
    }
  }

  // The children of the root person, in the half circle mode those of the
  // shown family
  _children() {
    const shown = this.family && this._layout?.family
    if (!shown) {
      return rootRelatives(this._graph, this.grampsId, 'children')
    }
    return (shown.child_ref_list ?? [])
      .map(({ref}) => this._graph.person(ref))
      .filter(person => person?.gramps_id)
  }

  _openMenu(e) {
    this.renderRoot.getElementById('relatives-menu').open(e.target)
  }

  _openFamiliesMenu(e) {
    const menu = this.renderRoot.getElementById('families-menu')
    menu.anchorElement = e.target
    menu.open = true
  }
}

window.customElements.define('grampsjs-fan-chart', GrampsjsFanChart)
