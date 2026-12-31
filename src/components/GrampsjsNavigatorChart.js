import {css, html} from 'lit'

import {NavigatorChart} from '../charts/NavigatorChart.js'
import {fireEvent} from '../util.js'
import './GrampsjsNavigatorPanel.js'
import {GrampsjsRelationshipChart} from './GrampsjsRelationshipChart.js'

class GrampsjsNavigatorChart extends GrampsjsRelationshipChart {
  static get properties() {
    return {
      _selection: {state: true},
      _family: {state: true},
    }
  }

  constructor() {
    super(new NavigatorChart())
  }

  static get styles() {
    return [
      super.styles,
      css`
        .navigator {
          display: grid;
          grid-template-columns: minmax(0, 1fr) 0 clamp(
              min(280px, 45%),
              var(--panel-width, clamp(320px, 31%, 520px)),
              65%
            );
          height: calc(var(--grampsjs-content-height) - 85px);
        }
        .navigator #container {
          min-width: 0;
          overflow: hidden;
          height: 100%;
        }
        .navigator #container,
        .navigator #container svg * {
          -webkit-user-select: none;
          user-select: none;
        }
        .divider {
          position: relative;
          z-index: 4;
          width: 12px;
          justify-self: center;
          cursor: col-resize;
          touch-action: none;
          user-select: none;
        }
        .divider::before {
          content: '';
          position: absolute;
          inset: 0 5px;
        }
        .divider:is(:hover, :focus-visible, :active)::before {
          background: var(--md-sys-color-primary);
        }
        /* The circle itself shows keyboard focus via :focus-visible. */
        .navigator-card .navigator-focus:focus,
        .navigator .family-chip:focus {
          outline: none;
        }
        /* Scale the disc around its local origin, preserving the SVG
           translation of the button and the position of its icon. */
        .navigator-card
          :is(.navigator-focus, .add-person-btn)
          > circle:first-of-type {
          transform-origin: 0 0;
          stroke: transparent;
          stroke-width: 1.25;
        }
        .navigator-card
          :is(.navigator-focus, .add-person-btn):is(:hover, :focus-visible)
          > circle:first-of-type {
          opacity: 1;
          filter: brightness(1.18);
          stroke: rgb(255 255 255 / 75%);
        }
        .navigator .family-chip[role='button'] {
          transform-box: fill-box;
          transform-origin: center;
        }
        .navigator .family-chip:is(:hover, :focus-visible) {
          filter: brightness(1.18) drop-shadow(0 0 3px rgb(187 131 93 / 65%));
        }
        .navigator
          .family-chip[aria-pressed='false']:is(:hover, :focus-visible) {
          stroke: var(--md-sys-color-primary, #bb835d);
          stroke-width: 2.5;
        }
        @media (prefers-reduced-motion: no-preference) {
          .navigator .family-chip[role='button'] {
            transition: transform 140ms ease-out, filter 140ms ease-out,
              stroke 140ms ease-out;
          }
          .navigator .family-chip:is(:hover, :focus-visible) {
            transform: scale(1.15);
          }
          .navigator .family-chip:active {
            transform: scale(0.96);
            transition-duration: 65ms;
          }
          .navigator-card
            :is(.navigator-focus, .add-person-btn)
            > circle:first-of-type {
            transition: transform 140ms ease-out, filter 140ms ease-out,
              stroke 140ms ease-out;
          }
          .navigator-card
            :is(.navigator-focus, .add-person-btn):is(:hover, :focus-visible)
            > circle:first-of-type {
            transform: scale(1.17);
          }
          .navigator-card
            :is(.navigator-focus, .add-person-btn):active
            > circle:first-of-type {
            transform: scale(0.96);
            transition-duration: 65ms;
          }
        }
        @media (hover: hover) {
          .navigator-card:not(:hover):not(:focus-within)
            :is(.navigator-focus, .add-person-btn) {
            opacity: 0;
            pointer-events: none;
          }
        }
        @media (hover: none) {
          .navigator-card:not(.navigator-selected):not(:focus-within)
            :is(.navigator-focus, .add-person-btn) {
            opacity: 0;
            pointer-events: none;
          }
        }
        @media (max-width: 720px) {
          .divider {
            display: none;
          }
          .navigator {
            grid-template-columns: minmax(0, 1fr);
            grid-template-rows: 58% 42%;
          }
        }
      `,
    ]
  }

  render() {
    return html`<div class="navigator">
      <div id="container"></div>
      <div
        class="divider"
        role="separator"
        aria-orientation="vertical"
        tabindex="0"
        aria-label=${this._('Panel width')}
        @pointerdown=${this._startResize}
        @pointermove=${this._resizePanel}
        @keydown=${this._resizeKey}
        @dblclick=${e =>
          e.currentTarget.parentElement.style.removeProperty('--panel-width')}
      ></div>
      ${this._family
        ? html`<grampsjs-navigator-family
            active
            .appState=${this.appState}
            .grampsId=${this._family.gramps_id}
          ></grampsjs-navigator-family>`
        : html`<grampsjs-navigator-panel
            .focusId=${this.grampsId}
            .appState=${this.appState}
            active
            .grampsId=${this._selection?.gramps_id ?? ''}
          ></grampsjs-navigator-panel>`}
    </div>`
  }

  _startResize(event) {
    if (event.button !== 0 || !event.isPrimary) return
    const divider = event.currentTarget
    this._dragStart = {
      x: event.clientX,
      width: divider.nextElementSibling.getBoundingClientRect().width,
    }
    divider.setPointerCapture(event.pointerId)
  }

  _resizePanel(event) {
    const divider = event.currentTarget
    if (!divider.hasPointerCapture(event.pointerId) || !this._dragStart) return
    this._setPanelWidth(
      divider,
      this._dragStart.width + this._dragStart.x - event.clientX
    )
  }

  _resizeKey(event) {
    const divider = event.currentTarget
    const width = divider.nextElementSibling.getBoundingClientRect().width
    const steps = {
      ArrowLeft: width + 20,
      ArrowRight: width - 20,
      Home: 0,
      End: Infinity,
    }
    if (!Object.hasOwn(steps, event.key)) return
    event.preventDefault()
    this._setPanelWidth(divider, steps[event.key])
  }

  _setPanelWidth(divider, width) {
    const grid = divider.parentElement
    const total = grid.clientWidth
    const value = Math.min(
      total * 0.65,
      Math.max(Math.min(280, total * 0.45), width)
    )
    grid.style.setProperty('--panel-width', value + 'px')
  }

  handleResize() {
    super.handleResize()
    const divider = this.renderRoot.querySelector('.divider')
    if (!divider || !divider.parentElement.clientWidth) return
    const total = divider.parentElement.clientWidth
    divider.setAttribute(
      'aria-valuemin',
      Math.round(Math.min(280, total * 0.45))
    )
    divider.setAttribute('aria-valuemax', Math.round(total * 0.65))
    divider.setAttribute(
      'aria-valuenow',
      divider.nextElementSibling.offsetWidth
    )
  }

  _focus(person) {
    this._family = null
    this._selection = person
    fireEvent(this, 'pedigree:person-selected', {grampsId: person.gramps_id})
  }

  willUpdate(changed) {
    super.willUpdate(changed)
    if (!changed.has('data') && !changed.has('grampsId')) return
    if (this._family)
      this._family = changed.has('grampsId')
        ? null
        : this._graph.family(this._family.handle)
    const current =
      changed.has('grampsId') && this._selection?.gramps_id !== this.grampsId
        ? null
        : this._graph.person(this._selection?.handle)
    this._selection = current ?? null
  }

  chartOptions() {
    return {
      ...super.chartOptions(),
      canEdit: Boolean(this.appState.permissions?.canEdit),
      selectedHandle: this._selection?.handle,
      selectedFamily: this._family?.handle,
      chooseFamily: family => {
        this._selection = null
        this._family = family
      },
      choose: person => {
        this._family = null
        this._selection = person
      },
      focusLabel: this._('Focus on person'),
      focus: person => this._focus(person),
    }
  }
}

window.customElements.define('grampsjs-navigator-chart', GrampsjsNavigatorChart)
