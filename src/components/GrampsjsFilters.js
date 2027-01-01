import {LitElement, css, html, nothing} from 'lit'
import {classMap} from 'lit/directives/class-map.js'
import {styleMap} from 'lit/directives/style-map.js'
import {
  mdiAlertCircleOutline,
  mdiClose,
  mdiFilter,
  mdiFilterCogOutline,
  mdiFilterOff,
  mdiMenuDown,
} from '@mdi/js'

import {sharedStyles} from '../SharedStyles.js'
import '@material/web/button/filled-button'
import '@material/web/button/outlined-button'
import '@material/web/iconbutton/icon-button'

import './GrampsjsFilterBuilder.js'
import './GrampsjsFilterCheckboxes.js'
import './GrampsjsFilterChip.js'
import './GrampsjsFilterMime.js'
import './GrampsjsFilterObjectType.js'
import './GrampsjsFilterTags.js'
import './GrampsjsFilterText.js'
import './GrampsjsFilterType.js'
import './GrampsjsFilterYears.js'
import './GrampsjsGoqlInput.js'
import './GrampsjsHelpButton.js'
import './GrampsjsIcon.js'
import {renderIconSvg} from '../icons.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {fireEvent, clickKeyHandler} from '../util.js'
import {
  chipLabel,
  findSection,
  indexedRule,
  pillLabel,
  removePill,
  rulesEqual,
  sectionRules,
  setSectionRules,
  textFilter,
} from '../filterDefinitions.js'
import {pillsToTree, treeToFilters, treeToPills} from '../filterBuilder.js'

// The section of the GOQL expression, which has its own field applied on
// demand
const GOQL_SECTION = textFilter(s => s, {label: 'GOQL', rule: 'MatchesQuery'})

// The left edge of a popover below an anchor at `anchorLeft`, moved left as
// far as needed to keep it inside a container of `containerWidth`
export function popoverLeft(anchorLeft, popoverWidth, containerWidth) {
  return Math.max(0, Math.min(anchorLeft, containerWidth - popoverWidth))
}

// Whether a key event with the composed `path` comes from a dialog inside
// `container`, e.g. an object picker opened by a filter editor
export function keyFromNestedDialog(path, container) {
  const end = path.indexOf(container)
  const inside = end === -1 ? path : path.slice(0, end)
  return inside.some(
    node =>
      node?.localName === 'dialog' ||
      node?.localName === 'md-dialog' ||
      node?.getAttribute?.('role') === 'dialog'
  )
}

export class GrampsjsFilters extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        :host {
          display: block;
          position: relative;
        }

        .filtermenu {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 4px 8px;
        }

        slot[name='trailing'] {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 4px 8px;
          margin-left: auto;
        }

        .chips {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          margin: 12px 0 0 -5px;
        }

        #filteroff {
          --md-icon-button-icon-size: 20px;
        }

        #input-goql-container {
          display: flex;
          align-items: center;
        }

        #input-goql {
          flex: 1;
          margin-right: 12px;
        }

        #input-goql-container span {
          display: flex;
          align-items: center;
        }

        .hidden {
          display: none;
        }

        .sections {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
          padding: 12px 0 4px 0;
        }

        .section-chip {
          display: inline-flex;
          align-items: stretch;
          height: 36px;
          max-width: 100%;
          box-sizing: border-box;
          border: 1px solid var(--md-sys-color-outline-variant);
          border-radius: 8px;
          color: var(--mdc-theme-primary);
          overflow: hidden;
        }

        .section-chip.active {
          border-color: transparent;
          background-color: var(--mdc-theme-primary);
          color: var(--mdc-theme-on-primary);
        }

        .section-chip button {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          min-width: 0;
          margin: 0;
          padding: 0 8px 0 14px;
          border: none;
          background: none;
          color: inherit;
          font-family: inherit;
          font-size: 14px;
          font-weight: 500;
          cursor: pointer;
        }

        .section-chip #advanced {
          padding: 0 14px 0 10px;
        }

        .section-chip button.clear {
          padding: 0 10px 0 4px;
        }

        .section-chip button:hover {
          background-color: color-mix(in srgb, currentColor 8%, transparent);
        }

        .section-chip button:focus-visible {
          outline: 2px solid currentColor;
          outline-offset: -4px;
          border-radius: 8px;
        }

        .section-chip .label {
          max-width: 260px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }

        .popover {
          position: absolute;
          z-index: 20;
          box-sizing: border-box;
          width: max-content;
          min-width: min(260px, 100%);
          max-width: min(440px, 100%);
          padding: 16px;
          border-radius: 12px;
          background-color: var(--md-sys-color-surface-container);
          color: var(--md-sys-color-on-surface);
          box-shadow: 0 2px 6px 2px rgba(0, 0, 0, 0.15),
            0 1px 2px rgba(0, 0, 0, 0.3);
        }

        .popover:focus {
          outline: none;
        }

        .advanced {
          display: flex;
          align-items: center;
          flex-wrap: wrap;
          gap: 8px;
          font-size: 14px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      // sections of the filter panel, see filterDefinitions.js
      definitions: {type: Array},
      // endpoint name of the list's object type, e.g. 'people'; enables the
      // condition builder
      namespace: {type: String},
      open: {type: Boolean},
      // hides the GOQL section, e.g. for a list that is only filtered
      // locally and has no server query the expression could go to
      nogoql: {type: Boolean},
      // set by the view while its last request failed
      errorGoql: {type: Boolean},
      // hides the error while the expression is edited
      _goqlErrorHidden: {type: Boolean},
      _pills: {type: Array},
      // the filter of the condition builder while the facets can't show it
      _tree: {type: Object},
      // the id of the section whose popover is open, or ''
      _openId: {type: String},
      _popoverStyle: {type: Object},
    }
  }

  constructor() {
    super()
    this.definitions = []
    this.namespace = ''
    this.open = false
    this.nogoql = false
    this.errorGoql = false
    this._goqlErrorHidden = false
    this._pills = []
    this._tree = null
    this._openId = ''
    this._popoverStyle = {}
    this._handleOutsidePointer = this._handleOutsidePointer.bind(this)
    this._placePopover = this._placePopover.bind(this)
  }

  connectedCallback() {
    super.connectedCallback()
    document.addEventListener('pointerdown', this._handleOutsidePointer)
    window.addEventListener('resize', this._placePopover)
  }

  disconnectedCallback() {
    document.removeEventListener('pointerdown', this._handleOutsidePointer)
    window.removeEventListener('resize', this._placePopover)
    super.disconnectedCallback()
  }

  // Keeps the open popover at its chip, which moves when chips change
  updated(changed) {
    super.updated(changed)
    this._placePopover()
  }

  // the view's sections and the GOQL section
  get _sections() {
    return [...this.definitions, GOQL_SECTION]
  }

  // the sections whose rules go to the server
  get _serverSections() {
    return this._sections.filter(section => !section.local)
  }

  _isLocal(pill) {
    return findSection(this.definitions, pill.sectionId)?.local === true
  }

  // the active rules for the server
  get filters() {
    if (this._tree !== null) {
      return treeToFilters(this._tree)
    }
    return this._pills.filter(pill => !this._isLocal(pill)).map(p => p.rule)
  }

  // the active rules of the local sections
  get localFilters() {
    return this._pills.filter(pill => this._isLocal(pill)).map(p => p.rule)
  }

  render() {
    return html`
      <div class="filtermenu">
        <slot name="leading"></slot>
        ${this.open
          ? html`
              <md-filled-button @click="${this._handleFilterButton}">
                <grampsjs-icon
                  slot="icon"
                  path="${mdiFilter}"
                  color="currentColor"
                ></grampsjs-icon>
                ${this._('filter')}
              </md-filled-button>
            `
          : html`
              <md-outlined-button @click="${this._handleFilterButton}">
                <grampsjs-icon
                  slot="icon"
                  path="${mdiFilter}"
                  color="currentColor"
                ></grampsjs-icon>
                ${this._('filter')}
              </md-outlined-button>
            `}
        <md-icon-button
          id="filteroff"
          aria-label="${this._('Clear all filters')}"
          ?disabled="${!this._hasChips}"
          @click="${this._handleFilterOff}"
        >
          <grampsjs-icon path="${mdiFilterOff}"></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="filteroff" .appState="${this.appState}"
          >${this._('Clear all filters')}</grampsjs-tooltip
        >
        <slot name="trailing"></slot>
      </div>
      ${this.open ? this._renderSections() : this._renderActiveFilters()}
      ${this._openId ? this._renderPopover() : nothing}
      ${this.namespace
        ? html`<grampsjs-filter-builder
            .appState="${this.appState}"
            namespace="${this.namespace}"
            @filter-builder:apply="${this._handleBuilderApply}"
          ></grampsjs-filter-builder>`
        : nothing}
    `
  }

  // The active filters, while the sections are closed
  _renderActiveFilters() {
    return this._hasChips
      ? html`<div class="chips">${this._renderFilterChips()}</div>`
      : nothing
  }

  // A chip for each section. While the condition builder holds the filter,
  // only the local sections can be used.
  _renderSections() {
    const all = this.nogoql ? this.definitions : this._sections
    const sections =
      this._tree === null ? all : all.filter(section => section.local)
    return html`
      <div class="sections" role="group" aria-label="${this._('filter')}">
        ${this._tree === null ? nothing : this._renderAdvancedNotice()}
        ${sections.map(section => this._renderSectionChip(section))}
        ${this.namespace && this._tree === null
          ? html`<span class="section-chip">
              <button
                id="advanced"
                type="button"
                aria-haspopup="dialog"
                @click="${this._openBuilder}"
              >
                <grampsjs-icon
                  path="${mdiFilterCogOutline}"
                  width="18"
                  height="18"
                  color="currentColor"
                ></grampsjs-icon>
                <span class="label">${this._('Advanced filter')}</span>
              </button>
            </span>`
          : nothing}
      </div>
    `
  }

  _renderSectionChip(section) {
    const rules = sectionRules(this._pills, section.id)
    const active = rules.length > 0
    const label = chipLabel(s => this._(s), section, rules)
    return html`
      <span class="${classMap({'section-chip': true, active})}">
        <button
          class="open"
          type="button"
          data-section="${section.id}"
          aria-haspopup="dialog"
          aria-expanded="${this._openId === section.id ? 'true' : 'false'}"
          title="${active ? label : nothing}"
          @click="${() => this._toggleSection(section.id)}"
        >
          <span class="label">${label}</span>
          ${active
            ? nothing
            : html`<grampsjs-icon
                path="${mdiMenuDown}"
                width="18"
                height="18"
                color="currentColor"
              ></grampsjs-icon>`}
        </button>
        ${active
          ? html`<button
              class="clear"
              type="button"
              aria-label="${this._('Clear')}: ${section.label}"
              @click="${() => this._clearSection(section.id)}"
            >
              <grampsjs-icon
                path="${mdiClose}"
                width="16"
                height="16"
                color="currentColor"
              ></grampsjs-icon>
            </button>`
          : nothing}
      </span>
    `
  }

  _renderPopover() {
    const section = findSection(this._sections, this._openId)
    if (!section) {
      return nothing
    }
    const rules = sectionRules(this._pills, section.id)
    return html`
      <div
        class="popover"
        role="dialog"
        aria-label="${section.label}"
        tabindex="-1"
        style="${styleMap(this._popoverStyle)}"
        @keydown="${this._handlePopoverKey}"
        @filter-section:change="${this._handleSectionChange}"
      >
        ${section === GOQL_SECTION
          ? this._renderGoql()
          : this._renderSectionContent(section, rules)}
      </div>
    `
  }

  _renderAdvancedNotice() {
    return html`
      <div class="advanced">
        <span>${this._('The filter is edited in the advanced filter.')}</span>
        <md-outlined-button @click="${this._openBuilder}">
          ${this._('Edit')}
        </md-outlined-button>
      </div>
    `
  }

  get _hasChips() {
    return this._pills.length > 0 || this._tree !== null
  }

  _renderFilterChips() {
    return html`
      ${this._pills.map((pill, i) => this._renderPill(pill, i))}
      ${this._tree === null
        ? nothing
        : html`
            <grampsjs-filter-chip
              label="${this._('Advanced filter')}"
              @filter-chip:clear="${this._clearTree}"
            ></grampsjs-filter-chip>
          `}
    `
  }

  _renderPill(pill, i) {
    const section = findSection(this._sections, pill.sectionId)
    if (!section) {
      return nothing
    }
    const isGoql = section === GOQL_SECTION
    return html`
      <grampsjs-filter-chip
        label="${isGoql
          ? pill.rule.values[0]
          : pillLabel(s => this._(s), section, pill.rule)}"
        ?monospace="${isGoql}"
        @filter-chip:clear="${() => this._removePill(i)}"
      ></grampsjs-filter-chip>
    `
  }

  _renderSectionContent(section, rules) {
    switch (section.editor) {
      case 'years':
        return html`<grampsjs-filter-years
          .appState="${this.appState}"
          .section="${section}"
          .rules="${rules}"
        ></grampsjs-filter-years>`
      case 'text':
        return html`<grampsjs-filter-text
          .appState="${this.appState}"
          .section="${section}"
          .rules="${rules}"
        ></grampsjs-filter-text>`
      case 'type':
        return html`<grampsjs-filter-type
          .appState="${this.appState}"
          .section="${section}"
          .rules="${rules}"
        ></grampsjs-filter-type>`
      case 'tags':
        return html`<grampsjs-filter-tags
          .appState="${this.appState}"
          .section="${section}"
          .rules="${rules}"
        ></grampsjs-filter-tags>`
      case 'mime':
        return html`<grampsjs-filter-mime
          .appState="${this.appState}"
          .section="${section}"
          .rules="${rules}"
        ></grampsjs-filter-mime>`
      case 'objectType':
        return html`<grampsjs-filter-object-type
          .appState="${this.appState}"
          .section="${section}"
          .rules="${rules}"
        ></grampsjs-filter-object-type>`
      case 'checkboxes':
        return html`<grampsjs-filter-checkboxes
          .section="${section}"
          .rules="${rules}"
        ></grampsjs-filter-checkboxes>`
      default:
        return nothing
    }
  }

  _renderGoql() {
    return html`
      <div id="input-goql-container">
        <grampsjs-goql-input
          id="input-goql"
          label="${GOQL_SECTION.label}"
          @keydown="${this._handleGoqlKey}"
          @input="${this._hideGoqlError}"
          .value="${this._goql}"
          ?error="${this._hasGoqlError}"
        >
          ${this._hasGoqlError
            ? renderIconSvg(mdiAlertCircleOutline, null, 0, 'trailing-icon')
            : ''}
        </grampsjs-goql-input>
        <span
          ><md-filled-button
            @click="${this._applyGoql}"
            @keydown="${clickKeyHandler}"
            >${this._('Apply')}</md-filled-button
          ></span
        >
        <grampsjs-help-button
          path="user-guide/goql/"
          .appState="${this.appState}"
        ></grampsjs-help-button>
      </div>
    `
  }

  _handleSectionChange(e) {
    e.stopPropagation()
    const id = this._openId
    if (!rulesEqual(e.detail.rules, sectionRules(this._pills, id))) {
      this._setPills(setSectionRules(this._pills, id, e.detail.rules))
    }
  }

  _clearSection(id) {
    if (this._openId === id) {
      this._closePopover({apply: false})
    }
    this._setPills(setSectionRules(this._pills, id, []))
  }

  async _toggleSection(id) {
    const wasOpen = this._openId === id
    this._closePopover()
    if (wasOpen) {
      return
    }
    // measured while hidden, then placed
    this._popoverStyle = {visibility: 'hidden', left: '0px', top: '0px'}
    this._openId = id
    await this.updateComplete
    this._placePopover()
    await this.updateComplete
    this.renderRoot.querySelector('.popover')?.focus({preventScroll: true})
  }

  get _openChip() {
    return this.renderRoot?.querySelector(
      `button.open[data-section="${CSS.escape(this._openId)}"]`
    )
  }

  _placePopover() {
    const popover = this.renderRoot?.querySelector('.popover')
    const chip = popover && this._openChip
    if (!chip) {
      return
    }
    const host = this.getBoundingClientRect()
    const anchor = chip.getBoundingClientRect()
    const left = popoverLeft(
      anchor.left - host.left,
      popover.offsetWidth,
      host.width
    )
    const style = {
      left: `${left}px`,
      top: `${anchor.bottom - host.top + 4}px`,
    }
    if (
      style.left !== this._popoverStyle.left ||
      style.top !== this._popoverStyle.top ||
      this._popoverStyle.visibility
    ) {
      this._popoverStyle = style
    }
  }

  // Closes the popover. With `apply`, the years and text editors first
  // apply input that still waits for the typing to end.
  _closePopover({apply = true, focus = false} = {}) {
    if (!this._openId) {
      return
    }
    if (apply && this._openId !== GOQL_SECTION.id) {
      this.renderRoot
        .querySelector('.popover')
        ?.firstElementChild?._applyInput?.()
    }
    const chip = this._openChip
    this._openId = ''
    if (focus) {
      chip?.focus()
    }
  }

  _handlePopoverKey(e) {
    if (
      e.key === 'Escape' &&
      !e.defaultPrevented &&
      !keyFromNestedDialog(e.composedPath(), e.currentTarget)
    ) {
      e.stopPropagation()
      this._closePopover({focus: true})
    }
  }

  // A click outside the popover and its chip closes the popover
  _handleOutsidePointer(e) {
    if (!this._openId) {
      return
    }
    const path = e.composedPath()
    const popover = this.renderRoot.querySelector('.popover')
    if (!path.includes(popover) && !path.includes(this._openChip)) {
      this._closePopover()
    }
  }

  _removePill(i) {
    this._setPills(removePill(this._pills, i))
  }

  _setPills(pills) {
    this._pills = pills
    this._fireFiltersChanged()
  }

  _openBuilder() {
    this._closePopover()
    const serverPills = this._pills.filter(pill => !this._isLocal(pill))
    this.renderRoot
      .querySelector('grampsjs-filter-builder')
      ?.open(this._tree ?? pillsToTree(serverPills))
  }

  // Shows the builder's filter in the facets when they can show it. The
  // builder only edits the server rules, so the local pills stay.
  _handleBuilderApply(e) {
    const {tree} = e.detail
    const pills = treeToPills(tree, this._serverSections)
    const localPills = this._pills.filter(pill => this._isLocal(pill))
    this._pills = [...(pills ?? []), ...localPills]
    this._tree = pills === null ? tree : null
    this._fireFiltersChanged()
  }

  _clearTree() {
    this._tree = null
    this._fireFiltersChanged()
  }

  // the applied GOQL expression
  get _goql() {
    return sectionRules(this._pills, GOQL_SECTION.id)[0]?.values?.[0] ?? ''
  }

  _handleGoqlKey(event) {
    if (event.code === 'Enter') {
      this._applyGoql()
    } else if (event.code === 'Escape') {
      this._clearGoqlForm()
      this._hideGoqlError()
    }
  }

  _clearGoqlForm() {
    const input = this.renderRoot.querySelector('#input-goql')
    if (input !== null) {
      input.value = ''
    }
  }

  _applyGoql() {
    this._goqlErrorHidden = false
    const input = this.renderRoot.querySelector('#input-goql')
    if (input !== null) {
      const value = input.value.trim()
      const rules = value ? [indexedRule(GOQL_SECTION, value)] : []
      this._setPills(setSectionRules(this._pills, GOQL_SECTION.id, rules))
    }
  }

  // Views report any failed request as a GOQL error, which only concerns
  // the GOQL field while an expression is applied
  get _hasGoqlError() {
    return this.errorGoql && !this._goqlErrorHidden && this._goql !== ''
  }

  _hideGoqlError() {
    this._goqlErrorHidden = true
  }

  // every failed request shows the error again
  willUpdate(changed) {
    super.willUpdate(changed)
    if (changed.has('errorGoql') && this.errorGoql) {
      this._goqlErrorHidden = false
    }
  }

  _handleFilterButton() {
    this._closePopover()
    this.open = !this.open
  }

  _handleFilterOff() {
    this._closePopover({apply: false})
    this._pills = []
    this._tree = null
    this._clearGoqlForm()
    this._hideGoqlError()
    this._fireFiltersChanged()
  }

  _fireFiltersChanged() {
    fireEvent(this, 'filters:changed', {
      filters: this.filters,
      localFilters: this.localFilters,
    })
  }
}

window.customElements.define('grampsjs-filters', GrampsjsFilters)
