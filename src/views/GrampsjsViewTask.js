import {html} from 'lit'

import '../components/GrampsjsTask.js'
import {GrampsjsViewSource} from './GrampsjsViewSource.js'
import {fireEvent, isKeyEventInInput} from '../util.js'
import {taskNote} from '../taskConstants.js'
import {objectHistoryUrl, taskHistory} from '../taskHistory.js'
import {
  backlinkLinks,
  citationsUrl,
  citingLinks,
  noteLinks,
  ownObjects,
  taskLinks,
} from '../taskLinks.js'
import {loadTaskOrder} from '../taskNav.js'

// links in the description point to the pages of the objects
const NOTE_FORMAT = encodeURIComponent(
  JSON.stringify({link_format: '/{obj_class}/{gramps_id}'})
)

// The page of a task, edited in place. It has no edit mode, so the FAB and
// the edit mode shortcut do nothing; the page deletes the task itself.
//
// Besides the task, opening it loads the description as HTML and, for users
// who may see the history, the changes of the task and of its description;
// the citations of the task only if it has any.
export class GrampsjsViewTask extends GrampsjsViewSource {
  static get properties() {
    return {
      _noteHtml: {type: String},
      _history: {type: Array},
      _citations: {type: Array},
      _order: {type: Array},
    }
  }

  constructor() {
    super()
    this._className = 'source'
    this._resetExtras()
    this._order = []
    this._extrasKeys = null
    this._extrasRequest = 0
    this._raw = {sourceChanges: null, noteChanges: [], noteHtml: ''}
    this._boundHandleKey = this._handleKey.bind(this)
  }

  _resetExtras() {
    this._noteHtml = ''
    this._history = null
    this._citations = []
  }

  connectedCallback() {
    super.connectedCallback()
    window.addEventListener('keydown', this._boundHandleKey)
  }

  disconnectedCallback() {
    window.removeEventListener('keydown', this._boundHandleKey)
    super.disconnectedCallback()
  }

  update(changed) {
    if (changed.has('active') && this.active) {
      this._order = loadTaskOrder()
    }
    super.update(changed)
  }

  renderElement() {
    return html`
      <grampsjs-task
        .saveNote="${data => this._saveNote(data)}"
        .source="${this._data}"
        .noteHtml="${this._noteHtml}"
        .history="${this._history}"
        .links="${this._links}"
        .order="${this._order}"
        .appState="${this.appState}"
        @task:delete="${this._deleteSelf}"
      ></grampsjs-task>
    `
  }

  get _links() {
    const data = this._data ?? {}
    return taskLinks({
      description: noteLinks(this._noteHtml),
      citing: citingLinks(this._citations),
      backlinks: backlinkLinks(data.extended?.backlinks, {skip: ['citation']}),
      own: ownObjects(data),
    })
  }

  _handleObjectLoaded(data) {
    this._order = loadTaskOrder()
    this._loadExtras(data)
  }

  // Loads what the page shows besides the task. The description and its
  // history load again only if the note changed, the task's history only if
  // the task changed, and its citations only when another task is shown.
  async _loadExtras(data) {
    const note = taskNote(data)
    const lang = this.appState.i18n?.lang || 'en'
    const keys = {
      task: data.handle,
      source: `${data.handle}:${data.change}`,
      note: `${note?.handle}:${note?.change}:${lang}`,
    }
    // compared with what was shown last, so a load that a newer one
    // overtook is fetched again
    const last = this._extrasKeys ?? {}
    if (keys.task !== last.task) {
      this._resetExtras()
    }
    this._extrasRequest += 1
    const request = this._extrasRequest
    const canViewHistory = Boolean(this.appState.permissions?.canViewPrivate)
    const get = url => this.appState.apiGet(url, {background: true})
    const noteChanged = keys.note !== last.note
    const [noteRes, noteHistory, sourceHistory, citations] = await Promise.all([
      note && noteChanged
        ? get(
            `/api/notes/${note.handle}?locale=${lang}&formats=html&format_options=${NOTE_FORMAT}`
          )
        : null,
      canViewHistory && note && noteChanged
        ? get(objectHistoryUrl('Note', note.handle))
        : null,
      canViewHistory && keys.source !== last.source
        ? get(objectHistoryUrl('Source', data.handle))
        : null,
      keys.task !== last.task && data.backlinks?.citation?.length > 0
        ? get(citationsUrl(data.gramps_id))
        : null,
    ])
    if (request !== this._extrasRequest) {
      return
    }
    if (keys.task !== last.task) {
      this._raw = {sourceChanges: null, noteChanges: [], noteHtml: ''}
    }
    this._extrasKeys = keys
    const raw = this._raw
    if (noteChanged) {
      raw.noteHtml = noteRes?.data?.formatted?.html ?? ''
      raw.noteChanges = Array.isArray(noteHistory?.data) ? noteHistory.data : []
    }
    if (Array.isArray(sourceHistory?.data)) {
      raw.sourceChanges = sourceHistory.data
    }
    if (Array.isArray(citations?.data)) {
      this._citations = citations.data
    }
    this._noteHtml = raw.noteHtml
    this._history = raw.sourceChanges ? this._makeHistory(data) : null
  }

  _makeHistory(data) {
    const tagNames = Object.fromEntries(
      (data.extended?.tags ?? []).map(tag => [tag.handle, tag.name])
    )
    return taskHistory(this._raw, (s, ...args) => this._(s, ...args), {
      tagNames,
    })
  }

  // j and k step to the next and previous task of the list
  _handleKey(e) {
    if (
      !this.active ||
      e.defaultPrevented ||
      e.ctrlKey ||
      e.metaKey ||
      e.altKey ||
      !['j', 'k'].includes(e.key) ||
      isKeyEventInInput(e) ||
      e.composedPath().some(el => el.tagName === 'GRAMPSJS-EDITOR')
    ) {
      return
    }
    const task = this.renderRoot.querySelector('grampsjs-task')
    if (task) {
      e.preventDefault()
      task.step(e.key === 'k' ? -1 : 1)
    }
  }

  // Updates the task's note, or adds it if `data` has no handle. Resolves to
  // whether the save succeeded, after the task is reloaded.
  async _saveNote(data) {
    const res = data.handle
      ? await this.appState.apiPut(`/api/notes/${data.handle}`, data)
      : await this.appState.apiPost('/api/notes/', data)
    if ('error' in res) {
      fireEvent(this, 'grampsjs:error', {message: res.error})
      return false
    }
    if (data.handle) {
      await this._updateData(false)
      return true
    }
    const [obj] = res.data
    return this.addHandle(obj.handle, this._data, this._className, 'note_list')
  }

  // eslint-disable-next-line class-methods-use-this
  get _pathAfterDelete() {
    return 'tasks'
  }

  // eslint-disable-next-line class-methods-use-this
  _objectPath(grampsId) {
    return `task/${grampsId}`
  }

  // The note with the description gets the privacy of the task. It becomes
  // private before the task and public after it, so a failed request never
  // leaves the description more public than the task.
  async handleEditAction(e) {
    const isPrivate = e.detail.data?.private
    const note = taskNote(this._data)
    if (
      e.detail.action !== 'updateProp' ||
      isPrivate === undefined ||
      !note ||
      Boolean(note.private) === isPrivate
    ) {
      super.handleEditAction(e)
      return
    }
    const updateTask = () =>
      this.updateProp(
        this._data,
        this._className,
        e.detail.data,
        e.detail.editorDraftPrefix
      )
    if (!isPrivate && !(await updateTask())) {
      return
    }
    const res = await this.appState.apiPut(`/api/notes/${note.handle}`, {
      ...note,
      private: isPrivate,
    })
    if ('error' in res) {
      fireEvent(this, 'grampsjs:error', {message: res.error})
      return
    }
    if (isPrivate) {
      await updateTask()
    } else {
      await this._updateData(false)
    }
  }

  // eslint-disable-next-line class-methods-use-this
  renderFab() {
    return ''
  }

  // eslint-disable-next-line class-methods-use-this
  _toggleEditMode() {}
}

window.customElements.define('grampsjs-view-task', GrampsjsViewTask)
