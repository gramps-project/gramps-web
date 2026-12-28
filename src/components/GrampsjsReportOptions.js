import {LitElement, css, html} from 'lit'
import '@material/web/select/filled-select.js'
import '@material/web/select/select-option.js'
import '@material/web/switch/switch'
import '@material/web/textfield/filled-text-field.js'

import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {
  fireEvent,
  reportSelectItemLabel,
  reportSelectItemValue,
} from '../util.js'

const _forbiddenOptions = ['css', 'of', 'style']

// Options that include media files, by report ID, together with the options
// that only matter when images are included. The backend always turns images
// off, since media paths can point outside the media folder.
const _forbiddenReportOptions = {
  indiv_complete: ['images'],
  det_ancestor_report: ['incphotos'],
  det_descendant_report: ['incphotos'],
  rel_graph: ['includeImages', 'imageOnTheSide'],
  familylines_graph: ['incimages', 'imageonside', 'imagesize'],
}

// Options for the person or family that the filter of a report refers to
const _centerOptions = ['pid', 'family_id']

export class GrampsjsReportOptions extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        .option {
          display: grid;
          grid-template-columns: 20em minmax(0, 40em);
          column-gap: 1em;
          align-items: start;
          margin-bottom: 1em;
        }

        .label {
          font-size: 16px;
          line-height: 24px;
          /* first line level with the text inside the 56px fields */
          padding-top: 16px;
        }

        .boolean .label {
          padding-top: 0;
        }

        .label .help {
          display: block;
          font-size: 14px;
          line-height: 20px;
          color: var(--grampsjs-body-font-color-60);
        }

        .boolean md-switch {
          margin-top: 1px;
        }

        .form {
          min-width: 0;
        }

        md-filled-text-field,
        md-filled-select {
          width: 100%;
          min-width: 0;
        }

        md-switch {
          --md-switch-track-height: 22px;
          --md-switch-track-width: 38px;
          --md-switch-handle-height: 16px;
          --md-switch-handle-width: 16px;
          --md-switch-selected-handle-height: 16px;
          --md-switch-selected-handle-width: 16px;
          --md-switch-pressed-handle-height: 18px;
          --md-switch-pressed-handle-width: 18px;
        }

        @media (max-width: 768px) {
          .option {
            grid-template-columns: minmax(0, 1fr);
            row-gap: 0.5em;
          }

          .label {
            padding-top: 0;
          }
        }
      `,
    ]
  }

  static get properties() {
    return {
      reportId: {type: String},
      optionsDict: {type: Array},
      optionsHelp: {type: Array},
      optionsLabels: {type: Object},
      // names of the filters by option, with %s for the center person or
      // family; not sent by older backends
      optionsFilterNames: {type: Object},
      // translations of the option labels, help texts and choices, by original
      strings: {type: Object},
      _options: {type: Object},
    }
  }

  constructor() {
    super()
    this.reportId = ''
    this.optionsDict = []
    this.optionsHelp = []
    this.optionsLabels = {}
    this.optionsFilterNames = {}
    this.strings = {}
    this._options = {}
  }

  willUpdate(changed) {
    super.willUpdate(changed)
    if (changed.has('optionsDict') && Object.keys(this.optionsDict).length) {
      // Reset and re-populate whenever optionsDict changes (i.e. a different
      // report is opened) so values from a previous report don't leak through.
      // Every rendered option gets the value the form shows, so the backend
      // generates exactly what the user sees.
      const defaults = {}
      this._optionKeys().forEach(key => {
        defaults[key] = this._defaultValue(key)
      })
      this._options = defaults
      fireEvent(this, 'report-options:changed', this._options)
    }
  }

  update(changed) {
    super.update(changed)
    if (changed.has('strings')) {
      // As for new app strings (see GrampsjsAppStateMixin), the selects have
      // to read the text of their selected option again.
      this.renderRoot
        .querySelectorAll('md-filled-select')
        .forEach(select => select.updateValueAndDisplayText?.())
    } else if (changed.has('_options')) {
      // The filter names contain the center person.
      this.renderRoot
        .querySelector('md-filled-select#filter')
        ?.updateValueAndDisplayText?.()
    }
  }

  render() {
    return html` ${this._optionKeys().map(key => this._renderOption(key))} `
  }

  _optionKeys() {
    const forbidden = [
      ..._forbiddenOptions,
      ...(_forbiddenReportOptions[this.reportId] ?? []),
    ]
    const keys = Object.keys(this.optionsDict).filter(
      key => !forbidden.includes(key)
    )
    const center = this._centerOption()
    if (!center || !keys.includes('filter')) {
      return keys
    }
    // The filter refers to the center person, so that comes right above it.
    return keys
      .filter(key => key !== center)
      .flatMap(key => (key === 'filter' ? [center, key] : [key]))
  }

  _centerOption() {
    return _centerOptions.find(key => key in this.optionsDict)
  }

  _optionType(key) {
    const choices = this.optionsHelp[key]?.[2]
    if (!Array.isArray(choices)) {
      return 'string'
    }
    if (
      choices.length === 2 &&
      choices.includes('False') &&
      choices.includes('True')
    ) {
      return 'boolean'
    }
    return 'select'
  }

  // All values are strings because the API requires them.
  _defaultValue(key) {
    const val = this.optionsDict[key]
    const type = this._optionType(key)
    if (type === 'boolean') {
      return `${val}`.toLowerCase() === 'true' ? 'True' : 'False'
    }
    if (type === 'select') {
      // Some defaults are not among the choices (e.g. `off` defaults to
      // "print"), so fall back to PDF or the first choice.
      const values = this.optionsHelp[key][2].map(reportSelectItemValue)
      if (key === 'trans' && `${val}` === 'default') {
        const uiLanguage = this._uiLanguageChoice(values)
        if (uiLanguage) {
          return uiLanguage
        }
      }
      // The filter names of an older backend contain its default person.
      const homePerson = this.appState?.settings?.homePerson
      if (
        key === 'pid' &&
        values.includes(homePerson) &&
        (!('filter' in this.optionsDict) || this.optionsFilterNames?.filter)
      ) {
        return homePerson
      }
      if (values.includes(`${val}`)) {
        return `${val}`
      }
      return values.includes('pdf') ? 'pdf' : values[0] ?? ''
    }
    // Array-valued defaults (e.g. father_disp) must be sent to the
    // backend as bracket-notation strings so Gramps can parse them.
    return Array.isArray(val) ? JSON.stringify(val) : String(val ?? '')
  }

  // The report translation choice matching the UI language, falling back
  // from a regional variant (e.g. de_AT) to the base language.
  _uiLanguageChoice(values) {
    const lang = this.appState?.i18n?.lang
    if (!lang) {
      return ''
    }
    if (values.includes(lang)) {
      return lang
    }
    const base = lang.split('_')[0]
    return values.includes(base) ? base : ''
  }

  // The option's own label, as Gramps shows it next to the input, with the
  // help text below it. Without a label (older backends), the help text is
  // the label.
  _label(key) {
    const label = this.optionsLabels?.[key]
    const description = this.optionsHelp[key]?.[1]
    if (!label) {
      return description ? this._t(description) : key
    }
    const help =
      description && description !== label ? this._t(description) : ''
    return html`${this._t(label).replace(/\s*\n\s*/g, ' ')}${help
      ? html`<span class="help">${help}</span>`
      : ''}`
  }

  // A text of the report in the user's language
  _t(text) {
    return this.strings?.[text] ?? this._(text)
  }

  _renderOption(key) {
    const type = this._optionType(key)
    if (type === 'boolean') {
      return this._renderBooleanOption(key)
    }
    if (type === 'select') {
      return this._renderArrayOption(key)
    }
    return this._renderStringOption(key)
  }

  _renderBooleanOption(key) {
    return html`
      <div class="option boolean">
        <span class="label">${this._label(key)}</span>
        <span class="form">
          <md-switch
            id="${key}"
            ?selected="${this._options[key] === 'True'}"
            @change="${this._handleSwitch}"
          >
          </md-switch>
        </span>
      </div>
    `
  }

  _renderArrayOption(key) {
    const centerName = this.optionsFilterNames?.[key] ? this._centerName() : ''
    return html`
      <div class="option">
        <span class="label">${this._label(key)}</span>
        <span class="form">
          <md-filled-select id="${key}" @change="${this._handleSelect}">
            ${this.optionsHelp[key][2].map(item =>
              this._renderSelectItem(
                item,
                this._options[key],
                this._filterName(key, item, centerName)
              )
            )}
          </md-filled-select>
        </span>
      </div>
    `
  }

  _renderStringOption(key) {
    const label = this._label(key)
    const help = this.optionsHelp[key]?.[2]
    const helper = typeof help === 'string' ? help : ''
    return html`
      <div class="option">
        <span class="label">${label}</span>
        <span class="form">
          <md-filled-text-field
            @input="${this._handleText}"
            id="${key}"
            .value="${String(this._options[key] ?? '')}"
            supporting-text="${this._(helper)}"
            type="${helper.includes('A number') ? 'number' : 'text'}"
            step="any"
          ></md-filled-text-field>
        </span>
      </div>
    `
  }

  // eslint-disable-next-line class-methods-use-this
  _renderSelectItem(key, value, labelOverride) {
    const itemValue = reportSelectItemValue(key)
    const selected = itemValue === value
    const label =
      labelOverride || reportSelectItemLabel(key, item => this._t(item))
    return html`
      <md-select-option value="${itemValue}" ?selected=${selected}>
        <div slot="headline">${label}</div>
      </md-select-option>
    `
  }

  // The name of the selected center person or family, as Gramps shows it in
  // the names of the filters
  _centerName() {
    const center = this._centerOption()
    const id = this._options[center]
    const choice = this.optionsHelp[center]?.[2]?.find(
      item => reportSelectItemValue(item) === id
    )
    if (!choice) {
      return ''
    }
    const label = reportSelectItemLabel(choice)
    if (center === 'pid') {
      return label || id
    }
    // Unknown parents leave a comma at the start or end.
    const parents = label.replace(/^[,\s]+|[,\s]+$/g, '')
    return parents ? `${parents} (${id})` : id
  }

  // The name of a filter with the selected center person or family. The choice
  // itself always contains the default one of the backend.
  _filterName(key, choice, centerName) {
    const name = this.optionsFilterNames?.[key]?.[reportSelectItemValue(choice)]
    if (!centerName || !name?.includes('%s')) {
      return ''
    }
    // _() would fill the placeholder itself
    const text =
      this.strings?.[name] ?? this.appState?.i18n?.strings?.[name] ?? name
    return text.replace('%s', () => centerName)
  }

  _handleSwitch(e) {
    this._options = {
      ...this._options,
      [e.target.id]: e.target.selected ? 'True' : 'False',
    }
    fireEvent(this, 'report-options:changed', this._options)
  }

  _handleSelect(e) {
    this._options = {
      ...this._options,
      [e.target.id]: e.target.value,
    }
    fireEvent(this, 'report-options:changed', this._options)
  }

  _handleText(e) {
    this._options = {
      ...this._options,
      [e.target.id]: e.target.value,
    }
    fireEvent(this, 'report-options:changed', this._options)
  }
}

window.customElements.define('grampsjs-report-options', GrampsjsReportOptions)
