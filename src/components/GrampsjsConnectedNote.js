import {html} from 'lit'
import {GrampsjsConnectedComponent} from './GrampsjsConnectedComponent.js'
import {fireEvent} from '../util.js'
import {setChecklistItem} from './noteChecklists.js'
import './GrampsjsNoteContent.js'

export class GrampsjsConnectedNote extends GrampsjsConnectedComponent {
  static get properties() {
    return {
      handle: {type: String},
      framed: {type: Boolean},
      // whether clicking a checklist box saves the note
      checklistEditable: {type: Boolean},
    }
  }

  constructor() {
    super()
    this.handle = ''
    this.framed = true
    this.checklistEditable = false
  }

  getUrl() {
    if (!this.handle) {
      return ''
    }
    const options = {
      link_format: `/{obj_class}/{gramps_id}`,
    }
    return `/api/notes/${this.handle}?locale=${
      this.appState.i18n.lang || 'en'
    }&profile=all&extend=all&formats=html&format_options=${encodeURIComponent(
      JSON.stringify(options)
    )}`
  }

  renderContent() {
    return html`
      <grampsjs-note-content
        ?framed="${this.framed}"
        ?checklistEditable="${this.checklistEditable}"
        @checklist:toggle="${this._handleChecklistToggle}"
        .appState="${this.appState}"
        grampsId="${this._data.data.gramps_id}"
        content="${this._data?.data?.formatted?.html ||
        this._data?.data?.text?.string}"
      ></grampsjs-note-content>
    `
  }

  // eslint-disable-next-line class-methods-use-this
  renderLoading() {
    const skeleton =
      '<p><span class="skeleton" style="width:100%;">&nbsp;</span></p>'
    return html`<grampsjs-note-content
      ?framed="${this.framed}"
      content="${skeleton}"
    ></grampsjs-note-content>`
  }

  // Saves run one after the other, each on the note as reloaded by the one
  // before, so quick clicks on several boxes all count
  _handleChecklistToggle(e) {
    const {index, state} = e.detail
    this._checklistSaves = (this._checklistSaves ?? Promise.resolve()).then(
      () => this._saveChecklistItem(index, state)
    )
  }

  // Saves the note with the item's new mark, then shows the note as saved,
  // or as it was if the save failed
  async _saveChecklistItem(index, state) {
    const note = this._data?.data
    const text = setChecklistItem(note?.text, index, state)
    if (text !== note?.text) {
      const {profile, extended, formatted, backlinks, ...data} = note
      const res = await this.appState.apiPut(`/api/notes/${note.handle}`, {
        ...data,
        text,
      })
      if ('error' in res) {
        fireEvent(this, 'grampsjs:error', {message: res.error})
      }
    }
    await this._updateData(false)
  }

  update(changed) {
    super.update(changed)
    if (changed.has('handle')) {
      this._updateData()
    }
  }
}

window.customElements.define('grampsjs-connected-note', GrampsjsConnectedNote)
