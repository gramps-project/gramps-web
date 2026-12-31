import {css, html} from 'lit'
import {
  mdiOpenInNew,
  mdiPencil,
  mdiCheck,
  mdiPlus,
  mdiCrosshairsGps,
} from '@mdi/js'
import '@material/web/iconbutton/icon-button.js'
import {fireEvent} from '../util.js'
import {GrampsjsViewPerson} from '../views/GrampsjsViewPerson.js'

import {GrampsjsViewFamily} from '../views/GrampsjsViewFamily.js'

const navigatorPanel = Base =>
  class extends Base {
    static get properties() {
      return {...super.properties, focusId: {type: String}}
    }

    get embedded() {
      return true
    }

    static get styles() {
      return [
        super.styles,
        css`
          :host {
            display: flex;
            flex-direction: column;
            margin: 0;
            min-height: 0;
            min-width: 0;
            position: relative;
            overflow: hidden;
            color: var(--grampsjs-body-font-color);
            background: var(--md-sys-color-surface);
            box-sizing: border-box;
            border-top: 1px solid var(--md-sys-color-outline-variant, #8885);
            border-inline-start: 1px solid
              var(--md-sys-color-outline-variant, #8885);
          }
          section {
            flex: 1;
            overflow: auto;
            box-sizing: border-box;
            padding: 4px 26px 20px;
            overscroll-behavior: contain;
          }
          header {
            display: flex;
            align-items: center;
            justify-content: end;
            padding: 6px 12px 0;
          }
          .tree-actions {
            display: flex;
            margin-inline-end: auto;
          }
          #focus-person,
          #add-relative {
            --md-icon-button-state-layer-width: 34px;
            --md-icon-button-state-layer-height: 34px;
          }
          #focus-person grampsjs-icon,
          #add-relative grampsjs-icon {
            width: 16px;
            height: 16px;
            padding: 3px;
            border-radius: 50%;
            background: #895637;
          }
          #add-relative grampsjs-icon {
            background: var(--mdc-theme-secondary, #0277bd);
          }
          p small {
            font-size: 0.85em;
          }
          p {
            height: 100%;
            display: grid;
            place-items: center;
            align-content: center;
            gap: 8px;
            text-align: center;
            padding: 0 28px;
            margin: 0;
            line-height: 1.5;
            color: var(--grampsjs-body-font-color-70);
          }
        `,
      ]
    }

    handleEditAction(event) {
      if (
        this.edit &&
        this.canEdit &&
        this._data?.gramps_id === this.grampsId
      ) {
        super.handleEditAction(event)
      }
    }

    willUpdate(changed) {
      super.willUpdate(changed)
      if (changed.has('grampsId')) {
        this.edit = false
        this.editDialogContent = ''
        this.error = false
        this._clearData()
      }
      if (!this.canEdit) this.edit = false
    }

    renderContent() {
      if (!this.grampsId)
        return html`<p>
          <span
            >${this._(
              'Select a person in the tree to view their details.'
            )}</span
          >
          <small
            >${this._(
              'Double-click a person to focus the tree on them.'
            )}</small
          >
        </p>`
      if (!this._data?.handle)
        return html`<p role="status">
          ${this.error ? this._errorMessage : this._('Loading...')}
        </p>`
      const family = this._className === 'family'
      const label = this.edit
        ? this._('Finish editing')
        : this._(family ? 'Edit Family' : 'Edit Person')
      return html`<header>
          ${family
            ? ''
            : html`<div class="tree-actions">
                ${this.grampsId === this.focusId
                  ? ''
                  : html`<md-icon-button
                      id="focus-person"
                      title=${this._('Focus on person')}
                      aria-label=${this._('Focus on person')}
                      @click=${() =>
                        fireEvent(this, 'pedigree:person-selected', {
                          grampsId: this.grampsId,
                        })}
                    >
                      <grampsjs-icon
                        path=${mdiCrosshairsGps}
                        color="#ffffff"
                      ></grampsjs-icon>
                    </md-icon-button>`}
                ${this.canEdit
                  ? html`<md-icon-button
                      id="add-relative"
                      title=${this._('Add Family Member')}
                      aria-label=${this._('Add Family Member')}
                      @click=${() =>
                        fireEvent(this, 'add-new-person-relation', {
                          handle: this._data.handle,
                        })}
                    >
                      <grampsjs-icon
                        path=${mdiPlus}
                        color="#ffffff"
                      ></grampsjs-icon>
                    </md-icon-button>`
                  : ''}
              </div>`}
          ${this.canEdit
            ? html`<md-icon-button
                id=${family ? 'edit-family' : 'edit-person'}
                title=${label}
                aria-label=${label}
                aria-pressed=${String(this.edit)}
                @click=${() => {
                  this.edit = !this.edit
                }}
              >
                <grampsjs-icon
                  path=${this.edit ? mdiCheck : mdiPencil}
                ></grampsjs-icon>
              </md-icon-button>`
            : ''}
          <md-icon-button
            href=${'/' +
            this._className +
            '/' +
            encodeURIComponent(this.grampsId)}
            title=${this._('_Open')}
            aria-label=${this._('_Open')}
          >
            <grampsjs-icon path=${mdiOpenInNew}></grampsjs-icon>
          </md-icon-button>
        </header>
        <section class=${this.edit ? 'editing' : ''}>
          ${this.edit
            ? this.renderElement()
            : family
            ? html`<grampsjs-family
                preview
                .appState=${this.appState}
                .data=${this._data}
              ></grampsjs-family>`
            : html`<grampsjs-person
                preview
                .appState=${this.appState}
                .data=${this._data}
                .homePersonDetails=${this.homePersonDetails}
                .timelineData=${this._timelineData}
              ></grampsjs-person>`}
        </section>
        ${this.editDialogContent}`
    }
  }
customElements.define(
  'grampsjs-navigator-panel',
  navigatorPanel(GrampsjsViewPerson)
)
customElements.define(
  'grampsjs-navigator-family',
  navigatorPanel(GrampsjsViewFamily)
)
