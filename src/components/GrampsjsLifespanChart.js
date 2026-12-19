import {html, css} from 'lit'
import {zoomTransform} from 'd3-zoom'

import {LifespanChart} from '../charts/LifespanChart.js'
import {GrampsjsChartBase} from './GrampsjsChartBase.js'

class GrampsjsLifespanChart extends GrampsjsChartBase {
  static get styles() {
    return [
      super.styles,
      css`
        div#container {
          display: block;
          height: auto;
          max-height: calc(var(--grampsjs-content-height) - 85px);
          overflow-y: auto;
          box-sizing: border-box;
          /* The controls and the selected person of the view lie over the
             chart, so the first row starts below them */
          padding-top: 112px;
        }

        div#container svg {
          display: block;
          max-width: 100%;
        }
      `,
    ]
  }

  static get properties() {
    return {
      grampsId: {type: String},
      depth: {type: Number},
      nameDisplayFormat: {type: String},
      _familyEvents: {state: true},
    }
  }

  constructor() {
    super()
    this.grampsId = ''
    this.depth = 4
    this.nameDisplayFormat = ''
    this._familyEvents = {}
    this._familyEventsRequest = 0
    this._savedZoom = null
  }

  willUpdate(changed) {
    super.willUpdate(changed)
    // Keeps the zoom of the chart that is replaced by the next one
    const svg = this.renderRoot?.getElementById('container')?.querySelector('svg')
    this._savedZoom = svg ? zoomTransform(svg) : null
    if (changed.has('data')) {
      this._fetchFamilyEvents()
    }
  }

  // The marriages are events of the families, which the people do not include
  async _fetchFamilyEvents() {
    this._familyEventsRequest += 1
    const request = this._familyEventsRequest
    const handles = new Set(
      this.data.flatMap(person =>
        (person.extended?.families ?? []).flatMap(family =>
          (family.event_ref_list ?? []).map(ref => ref.ref)
        )
      )
    )
    if (handles.size === 0) {
      this._familyEvents = {}
      return
    }
    const result = await this.appState.apiGet(
      `/api/events/?handles=${[...handles].join(',')}&keys=handle,type,date`
    )
    if (request === this._familyEventsRequest) {
      this._familyEvents =
        'data' in result
          ? Object.fromEntries(result.data.map(event => [event.handle, event]))
          : {}
    }
  }

  chartLabels() {
    return {
      generations: [
        this._('Central Person'),
        this._('Parents'),
        this._('Grandparents'),
        this._('Great-grandparents'),
      ],
      generation: gen => this._('Generation %s', gen),
    }
  }

  renderChart() {
    if (
      !this._graph ||
      this.data.length === 0 ||
      !this.grampsId ||
      this.containerWidth <= 0
    ) {
      return ''
    }
    return html`
      ${LifespanChart(this._graph, {
        grampsId: this.grampsId,
        depth: this.depth,
        familyEvents: this._familyEvents,
        bboxWidth: this.containerWidth,
        bboxHeight: this.containerHeight,
        labels: this.chartLabels(),
        initialZoom: this._savedZoom,
        nameDisplayFormat: this.nameDisplayFormat,
      })}
    `
  }
}

window.customElements.define('grampsjs-lifespan-chart', GrampsjsLifespanChart)
