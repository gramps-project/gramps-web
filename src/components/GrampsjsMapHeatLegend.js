import {html, css, LitElement} from 'lit'

import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {heatmapLegendGradient} from '../mapHeatmap.js'

// The color ramp of the heat map, from few to many events.
class GrampsjsMapHeatLegend extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        :host {
          display: flex;
          align-items: center;
          gap: 6px;
          height: 36px;
          box-sizing: border-box;
          padding: 0 10px;
          border-radius: 12px;
          background: var(--md-sys-color-surface-container-high);
          color: var(--md-sys-color-on-surface-variant);
          box-shadow: 0 1px 4px var(--grampsjs-body-font-color-20);
          font-size: 12px;
          pointer-events: none;
        }

        .bar {
          width: 88px;
          height: 8px;
          border-radius: 4px;
          box-shadow: inset 0 0 0 1px var(--grampsjs-body-font-color-10);
        }
      `,
    ]
  }

  render() {
    return html`
      <span>${this._('few')}</span>
      <span
        class="bar"
        role="img"
        aria-label="${this._('Heat map')}"
        style="background: ${heatmapLegendGradient()}"
      ></span>
      <span>${this._('many')}</span>
    `
  }
}

window.customElements.define('grampsjs-map-heat-legend', GrampsjsMapHeatLegend)
