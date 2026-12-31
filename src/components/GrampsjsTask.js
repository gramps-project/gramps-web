import {html, css, LitElement, nothing} from 'lit'
import {mdiCheck, mdiClose, mdiDelete, mdiPencil} from '@mdi/js'
import {
  PRIORITY_ICONS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  priorityLabel,
  statusIcon,
  taskAttribute,
  taskNote,
} from '../taskConstants.js'
import {sharedStyles} from '../SharedStyles.js'

import '@material/web/button/text-button.js'
import '@material/web/dialog/dialog.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/select/outlined-select.js'
import '@material/web/select/select-option.js'

import './GrampsjsEditableTitle.js'
import './GrampsjsEditor.js'
import './GrampsjsFormNewTag.js'
import './GrampsjsIcon.js'
import './GrampsjsImg.js'
import './GrampsjsGallery.js'
import './GrampsjsTags.js'
import './GrampsjsTooltip.js'
import './GrampsjsNoteContent.js'
import './GrampsjsConnectedNote.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {getDraft} from '../api.js'
import {fireEvent, objectIconPath} from '../util.js'

// A task, edited in place by editors. Empty sections are hidden from
// viewers; editors see their headings with the button that fills them.
const EMPTY_TEXT = {_class: 'StyledText', string: '', tags: []}

// The caret position of a click as a DOM node and offset, also inside
// shadow roots, or null if the browser can't tell
function caretAtPoint(e, path) {
  const shadowRoots = path.map(el => el.shadowRoot).filter(Boolean)
  if (document.caretPositionFromPoint) {
    const pos = document.caretPositionFromPoint(e.clientX, e.clientY, {
      shadowRoots,
    })
    return pos ? {node: pos.offsetNode, offset: pos.offset} : null
  }
  const range = document.caretRangeFromPoint?.(e.clientX, e.clientY)
  return range ? {node: range.startContainer, offset: range.startOffset} : null
}

// The code-point position in `string` after the rendered text `before`.
// The rendered text breaks lines differently than the note text, so
// characters other than whitespace are counted. A position after a space
// goes after the space.
export function notePosition(before, string) {
  const chars = Array.from(string)
  let count = Array.from(before.replace(/\s/gu, '')).length
  let pos = 0
  while (pos < chars.length && count > 0) {
    if (!/\s/u.test(chars[pos])) {
      count -= 1
    }
    pos += 1
  }
  if (/\s$/u.test(before)) {
    while (pos < chars.length && /\s/u.test(chars[pos])) {
      pos += 1
    }
  }
  return pos
}

// The code-point position in the note text of a click on the rendered note,
// or the end of the text if the browser can't tell
function clickedTextPosition(e, path, note) {
  const string = note?.text?.string ?? ''
  const caret = caretAtPoint(e, path)
  if (caret === null || caret.node.nodeType !== Node.TEXT_NODE) {
    return Array.from(string).length
  }
  const walker = document.createTreeWalker(
    caret.node.getRootNode(),
    NodeFilter.SHOW_TEXT
  )
  let before = ''
  while (walker.nextNode()) {
    if (walker.currentNode === caret.node) {
      before += caret.node.nodeValue.slice(0, caret.offset)
      break
    }
    before += walker.currentNode.nodeValue
  }
  return notePosition(before, string)
}

export class GrampsjsTask extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        /* the task's toolbar, at the end of the heading's first line */
        .actions {
          float: right;
          margin: 12px 0 0 16px;
        }

        .page-actions {
          display: flex;
          gap: 4px;
          margin-top: -8px;
        }

        .dropdowns {
          margin-top: 36px;
        }

        .dropdowns md-outlined-select {
          margin-right: 12px;
          margin-bottom: 18px;
        }

        .properties {
          display: flex;
          flex-wrap: wrap;
          gap: 8px 32px;
          margin-top: 16px;
        }

        .property {
          display: flex;
          align-items: center;
          gap: 8px;
        }

        .property .label {
          color: var(--grampsjs-text-secondary-color);
        }

        .section-heading {
          display: flex;
          align-items: center;
          gap: 4px;
          margin-top: 2em;
          margin-bottom: 12px;
        }

        .section-heading h3 {
          margin: 0;
        }

        .controls {
          margin: 0.7em 0;
        }

        .description {
          cursor: text;
          border-radius: 8px;
          margin: 0 -8px;
          padding: 0 8px;
        }

        .description:hover {
          background-color: var(
            --grampsjs-editable-title-hover-background-color
          );
        }
      `,
    ]
  }

  static get properties() {
    return {
      source: {type: Object},
      saveNote: {attribute: false},
      actions: {attribute: false},
      _editingNote: {type: Boolean},
      _savingNote: {type: Boolean},
      _editingGallery: {type: Boolean},
      _showDeleteDialog: {type: Boolean},
      _dialogContent: {type: String},
    }
  }

  constructor() {
    super()
    this.source = {}
    this.actions = ''
    // Saves the note data; resolves to whether the save succeeded
    this.saveNote = async () => false
    this._editingNote = false
    this._savingNote = false
    this._editingGallery = false
    this._showDeleteDialog = false
    this._dialogContent = ''
  }

  connectedCallback() {
    super.connectedCallback()
    document.addEventListener('pointerdown', this._handleOutsideClick, true)
  }

  disconnectedCallback() {
    document.removeEventListener('pointerdown', this._handleOutsideClick, true)
    super.disconnectedCallback()
  }

  // A click outside the description editor ends editing, like a click
  // outside the title: an unchanged text closes, a changed one is saved.
  // Switching to another window is no click, so it saves nothing.
  _handleOutsideClick = e => {
    if (!this._editingNote || this._savingNote) {
      return
    }
    const editor = this.renderRoot.querySelector('grampsjs-editor')
    const controls = this.renderRoot.getElementById('note-controls')
    const path = e.composedPath()
    if (!editor || path.includes(editor) || path.includes(controls)) {
      return
    }
    if (JSON.stringify(editor.data) === JSON.stringify(this._noteText)) {
      this._handleCancelNote()
    } else {
      this._handleSaveNote()
    }
  }

  // A task opens with its description in the editor if there is an
  // unsaved draft of it, e.g. after leaving the page while editing. The
  // editor restores the draft and offers to discard it.
  willUpdate(changed) {
    const id = this.source?.gramps_id
    if (changed.has('source') && id && id !== this._draftCheckedFor) {
      this._draftCheckedFor = id
      this._editingNote = this.canEdit && this._hasNoteDraft(id)
    }
  }

  // Same conditions as the editor's for restoring a draft
  _hasNoteDraft(id) {
    const draft = getDraft(`task:${id}:task-note-editor`)
    const initial = JSON.stringify(this._noteText)
    return Boolean(
      draft?.data &&
        JSON.stringify(draft.data) !== initial &&
        (draft.base === undefined || JSON.stringify(draft.base) === initial)
    )
  }

  get _noteText() {
    return taskNote(this.source)?.text ?? EMPTY_TEXT
  }

  get canEdit() {
    return this.appState.permissions.canEdit
  }

  render() {
    if (Object.keys(this.source).length === 0) {
      return html``
    }
    return html`
      ${this.actions ? html`<div class="actions">${this.actions}</div>` : ''}
      <h2>
        <grampsjs-editable-title
          .value="${this.source.title}"
          prop="title"
          required
          ?editable="${this.canEdit}"
          .appState="${this.appState}"
        ></grampsjs-editable-title>
      </h2>
      ${this.canEdit ? this._renderPageActions() : ''}
      ${this.canEdit ? this._renderDropdowns() : this._renderProperties()}
      ${this._renderDescription()} ${this._renderAttachments()}
      ${this._renderTags()} ${this._renderDeleteDialog()} ${this._dialogContent}
    `
  }

  _renderPageActions() {
    return html`
      <div class="page-actions">
        <md-icon-button
          id="btn-source"
          href="/source/${this.source.gramps_id}"
          aria-label="${this._('Edit Source')}"
        >
          <grampsjs-icon
            path="${objectIconPath.source}"
            color="var(--mdc-theme-secondary)"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-source" .appState="${this.appState}"
          >${this._('Edit Source')}</grampsjs-tooltip
        >
        <md-icon-button
          id="btn-delete"
          aria-label="${this._('_Delete')}"
          @click="${() => {
            this._showDeleteDialog = true
          }}"
        >
          <grampsjs-icon
            path="${mdiDelete}"
            color="var(--mdc-theme-secondary)"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-delete" .appState="${this.appState}"
          >${this._('_Delete')}</grampsjs-tooltip
        >
      </div>
    `
  }

  _renderDeleteDialog() {
    if (!this._showDeleteDialog) {
      return ''
    }
    const close = () => {
      this._showDeleteDialog = false
    }
    return html`
      <md-dialog open @cancel="${close}" @close="${close}">
        <div slot="content">${this._('Delete this object?')}</div>
        <div slot="actions">
          <md-text-button @click="${close}">
            ${this._('Cancel')}
          </md-text-button>
          <md-text-button
            @click="${() => {
              close()
              fireEvent(this, 'task:delete')
            }}"
          >
            ${this._('_Delete')}
          </md-text-button>
        </div>
      </md-dialog>
    `
  }

  // a task can have a status outside TASK_STATUSES, e.g. from Gramps
  // desktop, which the select shows as well
  _renderDropdowns() {
    const status = this._status
    const statuses =
      status && !TASK_STATUSES.includes(status)
        ? [...TASK_STATUSES, status]
        : TASK_STATUSES
    const priority = priorityLabel(this._priority)
    return html`
      <p class="dropdowns">
        <md-outlined-select
          label="${this._('Status')}"
          id="select-status"
          @change="${this._handleStatusChange}"
        >
          ${status
            ? this._renderIcon(
                statusIcon(status, {solid: true}),
                'leading-icon'
              )
            : ''}
          ${statuses.map(
            value => html`
              <md-select-option
                value="${value}"
                ?selected="${status === value}"
              >
                ${this._renderIcon(statusIcon(value, {solid: true}), 'start')}
                <div slot="headline">${this._(value)}</div>
              </md-select-option>
            `
          )}
        </md-outlined-select>
        <md-outlined-select
          label="${this._('Priority')}"
          id="select-priority"
          @change="${this._handlePrioChange}"
        >
          ${priority
            ? this._renderIcon(PRIORITY_ICONS[priority], 'leading-icon')
            : ''}
          ${TASK_PRIORITIES.map(
            ({label, value}) => html`
              <md-select-option
                value="${value}"
                ?selected="${priority === label}"
              >
                ${this._renderIcon(PRIORITY_ICONS[label], 'start')}
                <div slot="headline">${this._(label)}</div>
              </md-select-option>
            `
          )}
        </md-outlined-select>
      </p>
    `
  }

  // status and priority as text, for viewers
  _renderProperties() {
    const status = this._status
    const priority = priorityLabel(this._priority)
    return html`
      <div class="properties">
        ${status
          ? html`<span class="property">
              <span class="label">${this._('Status')}</span>
              ${this._renderIcon(statusIcon(status, {solid: true}))}
              ${this._(status)}
            </span>`
          : ''}
        ${priority
          ? html`<span class="property">
              <span class="label">${this._('Priority')}</span>
              ${this._renderIcon(PRIORITY_ICONS[priority])} ${this._(priority)}
            </span>`
          : ''}
      </div>
    `
  }

  // eslint-disable-next-line class-methods-use-this
  _renderIcon(icon, slot) {
    return html`<grampsjs-icon
      slot="${slot ?? nothing}"
      path="${icon.path}"
      color="${icon.color ?? nothing}"
      height="20"
      width="20"
    ></grampsjs-icon>`
  }

  // the heading of a section, with the button that starts editing it
  _renderHeading(label, id, editing, onEdit) {
    return html`
      <div class="section-heading">
        <h3>${label}</h3>
        ${this.canEdit && !editing
          ? html`
              <md-icon-button
                id="${id}"
                class="edit"
                aria-label="${this._('Edit')}"
                @click="${onEdit}"
              >
                <grampsjs-icon
                  path="${mdiPencil}"
                  color="var(--mdc-theme-secondary)"
                ></grampsjs-icon>
              </md-icon-button>
              <grampsjs-tooltip for="${id}" .appState="${this.appState}"
                >${this._('Edit')}</grampsjs-tooltip
              >
            `
          : ''}
      </div>
    `
  }

  _renderDescription() {
    const note = taskNote(this.source)
    if (!note && !this.canEdit) {
      return ''
    }
    return html`
      ${this._renderHeading(
        this._('Description'),
        'btn-edit-note',
        this._editingNote,
        this._handleEditNote
      )}
      ${this._editingNote
        ? html`
            <grampsjs-editor
              id="task-note-editor"
              .initialData=${this._noteText}
              .appState="${this.appState}"
            ></grampsjs-editor>
            <div class="controls" id="note-controls">
              <md-icon-button
                class="edit"
                id="btn-save-note"
                ?disabled="${this._savingNote}"
                aria-label="${this._('_Save')}"
                @click="${this._handleSaveNote}"
              >
                <grampsjs-icon
                  path="${mdiCheck}"
                  color="var(--mdc-theme-secondary)"
                ></grampsjs-icon>
              </md-icon-button>
              <grampsjs-tooltip for="btn-save-note" .appState="${this.appState}"
                >${this._('_Save')}</grampsjs-tooltip
              >
              <md-icon-button
                class="edit"
                id="btn-cancel-note"
                ?disabled="${this._savingNote}"
                aria-label="${this._('Cancel')}"
                @click="${this._handleCancelNote}"
              >
                <grampsjs-icon
                  path="${mdiClose}"
                  color="var(--mdc-theme-secondary)"
                ></grampsjs-icon>
              </md-icon-button>
              <grampsjs-tooltip
                for="btn-cancel-note"
                .appState="${this.appState}"
                >${this._('Cancel')}</grampsjs-tooltip
              >
            </div>
          `
        : ''}
      ${note && !this._editingNote ? this._renderNote(note) : ''}
    `
  }

  // For editors, clicking the description edits it, like the pencil in its
  // heading, which does the same by keyboard
  _renderNote(note) {
    const connected = html`<grampsjs-connected-note
      handle="${note.handle}"
      .appState="${this.appState}"
    ></grampsjs-connected-note>`
    if (!this.canEdit) {
      return connected
    }
    // eslint-disable-next-line lit-a11y/click-events-have-key-events
    return html`<div class="description" @click="${this._handleNoteClick}">
      ${connected}
    </div>`
  }

  // Clicks on links and buttons, and selecting text, don't start editing.
  // The cursor goes where the text was clicked.
  async _handleNoteClick(e) {
    const path = e.composedPath()
    const interactive = path.some(el =>
      ['A', 'BUTTON', 'INPUT'].includes(el.tagName)
    )
    const selection = window.getSelection?.()
    if (interactive || (selection && !selection.isCollapsed)) {
      return
    }
    const pos = clickedTextPosition(e, path, taskNote(this.source))
    this._handleEditNote()
    await this.updateComplete
    await this.renderRoot.querySelector('grampsjs-editor')?.focusAt(pos)
  }

  // media are added and removed right away, so editing ends with Done
  _renderAttachments() {
    const hasMedia = this.source?.media_list?.length > 0
    if (!hasMedia && !this.canEdit) {
      return ''
    }
    return html`
      ${this._renderHeading(
        this._('Attachments'),
        'btn-edit-gallery',
        this._editingGallery,
        this._handleEditGallery
      )}
      ${hasMedia || this._editingGallery
        ? html`
            <grampsjs-gallery
              ?edit="${this._editingGallery}"
              .appState="${this.appState}"
              .media=${this.source?.extended?.media}
              .mediaRef=${this.source?.media_list}
            ></grampsjs-gallery>
          `
        : ''}
      ${this._editingGallery
        ? html`
            <div class="controls">
              <md-icon-button
                id="btn-done-gallery"
                class="edit"
                aria-label="${this._('Done')}"
                @click="${this._handleEditGallery}"
              >
                <grampsjs-icon
                  path="${mdiCheck}"
                  color="var(--mdc-theme-secondary)"
                ></grampsjs-icon>
              </md-icon-button>
              <grampsjs-tooltip
                for="btn-done-gallery"
                .appState="${this.appState}"
                >${this._('Done')}</grampsjs-tooltip
              >
            </div>
          `
        : ''}
    `
  }

  _renderTags() {
    const tags = (this.source?.extended?.tags ?? []).filter(
      tag => tag.name !== 'ToDo'
    )
    if (tags.length === 0 && !this.canEdit) {
      return ''
    }
    return html`
      <div class="section-heading"><h3>${this._('Tags')}</h3></div>
      <grampsjs-tags
        .data="${this.source?.extended?.tags}"
        .hideTags="${['ToDo']}"
        noHeading
        ?edit="${this.canEdit}"
        .appState="${this.appState}"
        @tag:new="${this._handleNewTag}"
      ></grampsjs-tags>
    `
  }

  get _status() {
    return taskAttribute(this.source, 'Status')
  }

  get _priority() {
    return taskAttribute(this.source, 'Priority')
  }

  _handleEditGallery() {
    this._editingGallery = !this._editingGallery
  }

  _handleEditNote() {
    this._editingNote = true
  }

  // The editor stays open until the save succeeded and the task is reloaded.
  // An existing note keeps its type; a new one is a To Do note with the tags
  // of the task, like the note of a new task.
  async _handleSaveNote() {
    const editor = this.renderRoot.querySelector('grampsjs-editor')
    const text = editor.data
    const note = taskNote(this.source)
    let data = null
    if (note) {
      data = {...note, text}
    } else if (text.string.trim() !== '') {
      data = {
        text,
        type: 'To Do',
        tag_list: this.source.tag_list ?? [],
        private: Boolean(this.source.private),
      }
    }
    if (data !== null) {
      this._savingNote = true
      const saved = await this.saveNote(data)
      this._savingNote = false
      // Keep editing if the save failed or the text changed in the meantime
      if (!saved || editor.data !== text) {
        return
      }
    }
    editor.discardDraft()
    this._editingNote = false
  }

  _handleCancelNote() {
    this.renderRoot.querySelector('grampsjs-editor').discardDraft()
    this._editingNote = false
  }

  _handleStatusChange(e) {
    this._setAttribute('Status', `${e.target.value}`)
  }

  _handlePrioChange(e) {
    this._setAttribute('Priority', `${e.target.value}`)
  }

  _setAttribute(type, value) {
    const index = this.source.attribute_list.findIndex(att => att.type === type)
    if (this.source.attribute_list[index]?.value === value) {
      return
    }
    const data = {type, value}
    if (index === -1) {
      fireEvent(this, 'edit:action', {action: 'addAttribute', data})
    } else {
      fireEvent(this, 'edit:action', {action: 'updateAttribute', data, index})
    }
  }

  _handleCancelDialog() {
    this._dialogContent = ''
  }

  _handleNewTag() {
    this._dialogContent = html`
      <grampsjs-form-new-tag
        .appState="${this.appState}"
        .data="${this.source.tag_list}"
        dialogTitle="${this._('Add Tag')}"
        @object:save="${this._handleSaveTag}"
        @object:cancel="${this._handleCancelDialog}"
      >
      </grampsjs-form-new-tag>
    `
  }

  _handleSaveTag(e) {
    fireEvent(this, 'edit:action', {
      action: 'updateProp',
      data: {tag_list: e.detail.data},
    })
    e.preventDefault()
    e.stopPropagation()
    this._dialogContent = ''
  }
}

window.customElements.define('grampsjs-task', GrampsjsTask)
