/*
The page of a task, edited in place. The content is on the left: title,
description with its checklist, linked objects, attachments and revisions. A
column of properties is on the right, above the content on narrow screens.
Viewers without edit rights see the same page with plain values.
*/

import {html, css, LitElement, nothing} from 'lit'
import {classMap} from 'lit/directives/class-map.js'
import {
  mdiCheck,
  mdiChevronDown,
  mdiChevronUp,
  mdiClose,
  mdiContentSave,
  mdiDelete,
  mdiDotsVertical,
  mdiPencil,
} from '@mdi/js'
import {
  PRIORITY_ICONS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  priorityLabel,
  statusIcon,
  taskAttribute,
  taskNote,
  visibleTaskTags,
} from '../taskConstants.js'
import {
  checklistItems,
  checklistProgress,
  toggleChecklistItem,
} from '../taskChecklist.js'
import {taskNeighbours} from '../taskNav.js'
import {sharedStyles} from '../SharedStyles.js'

import '@material/web/button/filled-button.js'
import '@material/web/button/text-button.js'
import '@material/web/dialog/dialog.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/menu/menu.js'
import '@material/web/menu/menu-item.js'

import './GrampsjsEditableTitle.js'
import './GrampsjsEditor.js'
import './GrampsjsFormNewTag.js'
import './GrampsjsIcon.js'
import './GrampsjsGallery.js'
import './GrampsjsObjectActions.js'
import './GrampsjsObjectRevisions.js'
import './GrampsjsTags.js'
import './GrampsjsTooltip.js'
import './GrampsjsNoteContent.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'
import {
  fireEvent,
  menuSelectionHandler,
  objectIconPath,
  objectTypeSingular,
  prettyTimeDiffTimestamp,
} from '../util.js'

export class GrampsjsTask extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        :host {
          display: block;
          --task-hover: var(--grampsjs-body-font-color-5, rgba(0, 0, 0, 0.05));
        }

        .header {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 4px;
          margin-top: 8px;
        }

        .spacer {
          flex-grow: 1;
        }

        .secondary {
          color: var(--grampsjs-text-secondary-color);
        }

        .menu-anchor {
          position: relative;
        }

        .layout {
          display: flex;
          gap: 32px;
          align-items: flex-start;
        }

        article {
          flex: 1 1 420px;
          min-width: 0;
        }

        aside {
          flex: 0 0 300px;
          box-sizing: border-box;
          max-width: 100%;
          margin-top: 10px;
          padding: 8px;
          border: 1px solid var(--grampsjs-divider-color);
          border-radius: 16px;
        }

        @media (max-width: 900px) {
          .layout {
            flex-direction: column-reverse;
            align-items: stretch;
            gap: 16px;
          }

          article,
          aside {
            flex-basis: auto;
          }
        }

        /* keep the header on one line on phones */
        @media (max-width: 600px) {
          .header {
            gap: 0;
          }

          .header md-icon-button {
            --md-icon-button-state-layer-width: 32px;
            --md-icon-button-state-layer-height: 32px;
            width: 32px;
            height: 32px;
          }
        }

        .section-heading {
          display: flex;
          align-items: center;
          gap: 4px;
          min-height: 40px;
          margin-top: 2em;
          margin-bottom: 12px;
        }

        .section-heading h3 {
          margin: 0;
        }

        .progress {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-left: 8px;
        }

        .progress-bar {
          width: 120px;
          height: 6px;
          border-radius: 3px;
          background: var(--grampsjs-divider-color);
          overflow: hidden;
        }

        .progress-bar div {
          height: 100%;
          background: var(--grampsjs-task-done-solid, #2e7d32);
        }

        .description {
          --grampsjs-note-column-width: auto;
        }

        .description.editable {
          cursor: text;
        }

        .controls {
          margin: 0.7em 0;
        }

        .links {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }

        .link {
          display: flex;
          align-items: center;
          gap: 8px;
          overflow-wrap: anywhere;
        }

        .prop-row {
          display: flex;
          align-items: center;
          gap: 8px;
          width: 100%;
          min-height: 40px;
          box-sizing: border-box;
          padding: 4px 8px;
          border: 0;
          border-radius: 8px;
          background: transparent;
          font: inherit;
          color: inherit;
          text-align: left;
        }

        button.prop-row {
          cursor: pointer;
        }

        button.prop-row:hover,
        button.prop-row[aria-expanded='true'] {
          background: var(--task-hover);
        }

        button.prop-row:focus-visible {
          outline: 2px solid var(--md-sys-color-primary);
          outline-offset: 2px;
        }

        /* like the terms of the details on object pages */
        .prop-label {
          flex: 0 0 104px;
          font-size: 14px;
          color: var(--grampsjs-text-secondary-color);
          overflow-wrap: anywhere;
        }

        .prop-value {
          display: flex;
          align-items: center;
          gap: 8px;
          min-width: 0;
          overflow-wrap: anywhere;
        }

        grampsjs-tags {
          display: block;
          padding: 0 8px;
        }
      `,
    ]
  }

  static get properties() {
    return {
      source: {type: Object},
      // the description note as HTML with links to object pages
      noteHtml: {type: String},
      // when the task was added, in seconds, or 0 if unknown
      created: {type: Number},
      // the linked objects, as [{objectType, grampsId, label}]
      links: {type: Array},
      // the order of the task list, as [[handle, gramps_id]]
      order: {type: Array},
      saveNote: {attribute: false},
      _editingNote: {type: Boolean},
      _savingNote: {type: Boolean},
      _editingGallery: {type: Boolean},
      _showDeleteDialog: {type: Boolean},
      _dialogContent: {type: String},
      _openMenu: {type: String},
      _pendingText: {type: Object},
    }
  }

  constructor() {
    super()
    this.source = {}
    this.noteHtml = ''
    this.created = 0
    this.links = []
    this.order = []
    // Saves the note data; resolves to whether the save succeeded
    this.saveNote = async () => false
    this._editingNote = false
    this._savingNote = false
    this._editingGallery = false
    this._showDeleteDialog = false
    this._dialogContent = ''
    this._openMenu = ''
    // the description text after a checkbox was toggled, until it reloads
    this._pendingText = null
  }

  get canEdit() {
    return Boolean(this.appState?.permissions?.canEdit)
  }

  willUpdate(changed) {
    if (changed.has('noteHtml') || changed.has('source')) {
      this._pendingText = null
    }
    if (
      changed.has('source') &&
      changed.get('source')?.handle !== this.source?.handle
    ) {
      this._editingNote = false
      this._editingGallery = false
    }
  }

  render() {
    if (Object.keys(this.source ?? {}).length === 0) {
      return html``
    }
    return html`
      ${this._renderHeader()}
      <div class="layout">
        <article>
          <h2>
            <grampsjs-editable-title
              .value="${this.source.title}"
              prop="title"
              required
              ?editable="${this.canEdit}"
              .appState="${this.appState}"
            ></grampsjs-editable-title>
          </h2>
          ${this._renderDescription()} ${this._renderLinks()}
          ${this._renderAttachments()} ${this._renderRevisions()}
        </article>
        ${this._renderProperties()}
      </div>
      ${this._renderDeleteDialog()} ${this._dialogContent}
    `
  }

  // position in the list, previous and next, privacy and link, Done and the
  // menu
  _renderHeader() {
    const {position, total, prev, next} = this._neighbours
    return html`
      <div class="header">
        ${position > 0
          ? html`
              <span class="position secondary">${position} / ${total}</span>
              ${this._renderNavButton('prev', this._('Previous'), prev)}
              ${this._renderNavButton('next', this._('Next'), next)}
            `
          : ''}
        <span class="spacer"></span>
        <grampsjs-object-actions
          .data="${this.source}"
          .appState="${this.appState}"
          ?edit="${this.canEdit}"
          hideBookmark
        ></grampsjs-object-actions>
        ${this.canEdit ? this._renderEditActions() : ''}
      </div>
    `
  }

  _renderNavButton(key, label, grampsId) {
    const id = `btn-${key}`
    return html`
      <md-icon-button
        id="${id}"
        ?disabled="${!grampsId}"
        aria-label="${label}"
        @click="${() => this._navigate(grampsId)}"
      >
        <grampsjs-icon
          path="${key === 'prev' ? mdiChevronUp : mdiChevronDown}"
        ></grampsjs-icon>
      </md-icon-button>
      <grampsjs-tooltip for="${id}" .appState="${this.appState}"
        >${label}</grampsjs-tooltip
      >
    `
  }

  _renderEditActions() {
    return html`
      ${this._status === 'Done'
        ? ''
        : html`<md-filled-button
            id="btn-done"
            @click="${() => this._setAttribute('Status', 'Done')}"
          >
            <grampsjs-icon
              slot="icon"
              path="${mdiCheck}"
              color="currentColor"
            ></grampsjs-icon>
            ${this._('Done')}
          </md-filled-button>`}
      <span class="menu-anchor">
        <md-icon-button
          id="btn-more"
          aria-label="${this._('More options')}"
          aria-haspopup="menu"
          aria-expanded="${this._openMenu === 'more'}"
          @click="${() => this._toggleMenu('more')}"
        >
          <grampsjs-icon path="${mdiDotsVertical}"></grampsjs-icon>
        </md-icon-button>
        <md-menu
          id="menu-more"
          anchor="btn-more"
          positioning="popover"
          ?open="${this._openMenu === 'more'}"
          @closed="${this._handleMenuClosed('more')}"
          @close-menu="${menuSelectionHandler(item =>
            this._handleMoreAction(item.dataset.value)
          )}"
        >
          <md-menu-item data-value="source">
            <grampsjs-icon
              slot="start"
              path="${objectIconPath.source}"
            ></grampsjs-icon>
            <div slot="headline">${this._('Edit Source')}</div>
          </md-menu-item>
          <md-menu-item data-value="delete">
            <grampsjs-icon slot="start" path="${mdiDelete}"></grampsjs-icon>
            <div slot="headline">${this._('_Delete')}</div>
          </md-menu-item>
        </md-menu>
      </span>
    `
  }

  // an icon button in the colour of the edit buttons of other pages
  _renderEditButton(id, path, label, onClick, disabled = false) {
    return html`
      <md-icon-button
        id="${id}"
        class="edit"
        ?disabled="${disabled}"
        aria-label="${label}"
        @click="${onClick}"
      >
        <grampsjs-icon
          path="${path}"
          color="var(--mdc-theme-secondary)"
        ></grampsjs-icon>
      </md-icon-button>
      <grampsjs-tooltip for="${id}" .appState="${this.appState}"
        >${label}</grampsjs-tooltip
      >
    `
  }

  _renderDescription() {
    const note = taskNote(this.source)
    if (!note && !this.canEdit) {
      return ''
    }
    const text = this._pendingText ?? note?.text
    const {done, total} = checklistProgress(text?.string)
    return html`
      <section aria-labelledby="h-desc">
        <div class="section-heading">
          <h3 id="h-desc">${this._('Description')}</h3>
          ${this.canEdit && !this._editingNote
            ? this._renderEditButton(
                'btn-edit-note',
                mdiPencil,
                this._('Edit'),
                this._handleEditNote
              )
            : ''}
          ${total > 0 && !this._editingNote
            ? html`<span class="progress secondary">
                ${done} / ${total}
                <span
                  class="progress-bar"
                  role="progressbar"
                  aria-labelledby="h-desc"
                  aria-valuemin="0"
                  aria-valuemax="${total}"
                  aria-valuenow="${done}"
                  ><div style="width: ${(done / total) * 100}%"></div
                ></span>
              </span>`
            : ''}
        </div>
        ${this._renderDescriptionBody(note)}
      </section>
    `
  }

  _renderDescriptionBody(note) {
    if (this._editingNote) {
      return html`
        <grampsjs-editor
          id="task-note-editor"
          .initialData=${note?.text ?? {
            _class: 'StyledText',
            string: '',
            tags: [],
          }}
          .appState="${this.appState}"
          @keydown="${this._handleEditorKeyDown}"
        ></grampsjs-editor>
        <div class="controls">
          ${this._renderEditButton(
            'btn-save-note',
            mdiContentSave,
            this._('_Save'),
            this._handleSaveNote,
            this._savingNote
          )}
          ${this._renderEditButton(
            'btn-cancel-note',
            mdiClose,
            this._('Cancel'),
            this._handleCancelNote,
            this._savingNote
          )}
        </div>
      `
    }
    if (!note) {
      return ''
    }
    // Clicking the text edits it; links and checkboxes keep their own
    // clicks. The button in the heading does the same by
    // keyboard.
    /* eslint-disable lit-a11y/click-events-have-key-events */
    return html`
      <div
        class="${classMap({description: true, editable: this.canEdit})}"
        @click="${this._handleDescriptionClick}"
        @checklist:toggle="${this._handleChecklistToggle}"
      >
        <grampsjs-note-content
          .appState="${this.appState}"
          grampsId="${note.gramps_id}"
          content="${this.noteHtml ||
          '<p><span class="skeleton" style="width:100%;">&nbsp;</span></p>'}"
          checklist
          ?checklistDisabled="${!this.canEdit ||
          this._pendingText !== null ||
          !this.noteHtml}"
        ></grampsjs-note-content>
      </div>
    `
    /* eslint-enable lit-a11y/click-events-have-key-events */
  }

  _renderLinks() {
    if ((this.links ?? []).length === 0) {
      return ''
    }
    return html`
      <section aria-labelledby="h-links">
        <div class="section-heading">
          <h3 id="h-links">${this._('Linked')}</h3>
        </div>
        <div class="links">
          ${this.links.map(
            link => html`
              <div class="link">
                <grampsjs-icon
                  path="${objectIconPath[link.objectType]}"
                  color="var(--grampsjs-body-font-color-50)"
                  height="20"
                  width="20"
                  role="img"
                  aria-label="${this._(objectTypeSingular[link.objectType])}"
                ></grampsjs-icon>
                <a href="/${link.objectType}/${link.grampsId}"
                  >${link.label || link.grampsId}</a
                >
              </div>
            `
          )}
        </div>
      </section>
    `
  }

  // media are added and removed right away, so editing ends with Done
  _renderAttachments() {
    const hasMedia = this.source?.media_list?.length > 0
    if (!hasMedia && !this.canEdit) {
      return ''
    }
    return html`
      <section aria-labelledby="h-att">
        <div class="section-heading">
          <h3 id="h-att">${this._('Attachments')}</h3>
          ${this.canEdit
            ? this._renderEditButton(
                'btn-edit-gallery',
                this._editingGallery ? mdiCheck : mdiPencil,
                this._editingGallery ? this._('Done') : this._('Edit'),
                this._handleEditGallery
              )
            : ''}
        </div>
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
      </section>
    `
  }

  // like on the pages of other objects, which list them under the same
  // conditions
  _renderRevisions() {
    if (!this.appState?.permissions?.canViewPrivate) {
      return ''
    }
    return html`
      <section aria-labelledby="h-revisions">
        <div class="section-heading">
          <h3 id="h-revisions">${this._('Revisions')}</h3>
        </div>
        <grampsjs-object-revisions
          .appState="${this.appState}"
          objClass="Source"
          handle="${this.source.handle}"
          lastChange="${this.source.change ?? 0}"
        ></grampsjs-object-revisions>
      </section>
    `
  }

  _renderProperties() {
    const status = this._status
    const priority = priorityLabel(this._priority)
    return html`
      <aside aria-label="${this._('Properties')}">
        ${this._renderMenuRow({
          key: 'status',
          label: this._('Status'),
          value: status
            ? html`${this._renderIcon(statusIcon(status, {solid: true}))}
              ${this._(status)}`
            : '',
          items: this._statusItems,
          selected: status,
          onSelect: value => this._setAttribute('Status', value),
        })}
        ${this._renderMenuRow({
          key: 'priority',
          label: this._('Priority'),
          value: priority
            ? html`${this._renderIcon(PRIORITY_ICONS[priority])}
              ${this._(priority)}`
            : '',
          items: TASK_PRIORITIES.map(({label, value}) => ({
            value,
            label: this._(label),
            icon: PRIORITY_ICONS[label],
          })),
          selected: TASK_PRIORITIES.find(p => p.label === priority)?.value,
          onSelect: value => this._setAttribute('Priority', value),
        })}
        ${this._renderRow(
          this._('Created'),
          this.created ? this._formatDate(this.created) : ''
        )}
        ${this._renderRow(
          this._('Last changed'),
          this.source.change
            ? html`<span title="${this._formatTime(this.source.change)}"
                >${prettyTimeDiffTimestamp(
                  this.source.change,
                  this._lang
                )}</span
              >`
            : ''
        )}
        ${this._renderRow(this._('Gramps ID'), this.source.gramps_id)}
        ${this._renderTags()}
      </aside>
    `
  }

  // A row with a menu for editors, else plain. Items are {value, label, icon}.
  _renderMenuRow({key, label, value, items, selected, onSelect}) {
    const shown =
      value || html`<span class="secondary">${this._('None')}</span>`
    if (!this.canEdit) {
      return this._renderRow(label, shown)
    }
    const id = `prop-${key}`
    return html`
      <div class="menu-anchor">
        <button
          type="button"
          class="prop-row"
          id="${id}"
          aria-haspopup="menu"
          aria-expanded="${this._openMenu === key}"
          @click="${() => this._toggleMenu(key)}"
        >
          <span class="prop-label">${label}</span>
          <span class="prop-value">${shown}</span>
        </button>
        <md-menu
          id="menu-${key}"
          anchor="${id}"
          positioning="popover"
          ?open="${this._openMenu === key}"
          @closed="${this._handleMenuClosed(key)}"
          @close-menu="${menuSelectionHandler(item =>
            onSelect(item.dataset.value)
          )}"
        >
          ${items.map(
            item => html`
              <md-menu-item
                data-value="${item.value}"
                ?selected="${item.value === selected}"
                aria-checked="${item.value === selected}"
              >
                <grampsjs-icon
                  slot="start"
                  path="${item.icon.path}"
                  color="${item.icon.color ?? nothing}"
                  height="20"
                  width="20"
                ></grampsjs-icon>
                <div slot="headline">${item.label}</div>
              </md-menu-item>
            `
          )}
        </md-menu>
      </div>
    `
  }

  // eslint-disable-next-line class-methods-use-this
  _renderRow(label, value) {
    return html`
      <div class="prop-row">
        <span class="prop-label">${label}</span>
        <span class="prop-value"
          >${value || html`<span class="secondary">–</span>`}</span
        >
      </div>
    `
  }

  _renderTags() {
    if (visibleTaskTags(this.source).length === 0 && !this.canEdit) {
      return ''
    }
    return html`
      <grampsjs-tags
        .data="${this.source.extended?.tags ?? []}"
        .hideTags="${['ToDo']}"
        ?edit="${this.canEdit}"
        .appState="${this.appState}"
        @tag:new="${this._handleNewTag}"
      ></grampsjs-tags>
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

  // eslint-disable-next-line class-methods-use-this
  _renderIcon(icon) {
    return html`<grampsjs-icon
      path="${icon.path}"
      color="${icon.color ?? nothing}"
      height="20"
      width="20"
    ></grampsjs-icon>`
  }

  get _lang() {
    return this.appState?.i18n?.lang || 'en'
  }

  get _locale() {
    return this._lang.replace('_', '-')
  }

  _formatTime(timestamp) {
    return new Date(timestamp * 1000).toLocaleString(this._locale, {
      dateStyle: 'medium',
      timeStyle: 'short',
    })
  }

  _formatDate(timestamp) {
    return new Date(timestamp * 1000).toLocaleDateString(this._locale, {
      dateStyle: 'medium',
    })
  }

  get _neighbours() {
    return taskNeighbours(this.order ?? [], this.source?.handle)
  }

  get _status() {
    return taskAttribute(this.source, 'Status')
  }

  get _priority() {
    return taskAttribute(this.source, 'Priority')
  }

  // a task can have a status outside TASK_STATUSES, e.g. from Gramps
  // desktop, which the menu shows as well
  get _statusItems() {
    const status = this._status
    const statuses =
      status && !TASK_STATUSES.includes(status)
        ? [...TASK_STATUSES, status]
        : TASK_STATUSES
    return statuses.map(value => ({
      value,
      label: this._(value),
      icon: statusIcon(value, {solid: true}),
    }))
  }

  // Goes to the task with the Gramps ID
  _navigate(grampsId) {
    if (grampsId) {
      fireEvent(this, 'nav', {path: `task/${grampsId}`})
    }
  }

  // steps to the previous or next task in the list, for the j/k keys
  step(direction) {
    const {prev, next} = this._neighbours
    this._navigate(direction < 0 ? prev : next)
  }

  _toggleMenu(key) {
    this._openMenu = this._openMenu === key ? '' : key
  }

  _handleMenuClosed(key) {
    return () => {
      if (this._openMenu === key) {
        this._openMenu = ''
      }
    }
  }

  _handleMoreAction(action) {
    if (action === 'source') {
      fireEvent(this, 'nav', {path: `source/${this.source.gramps_id}`})
    } else if (action === 'delete') {
      this._showDeleteDialog = true
    }
  }

  _setAttribute(type, value) {
    const list = this.source.attribute_list ?? []
    const index = list.findIndex(att => att.type === type)
    if (list[index]?.value === value) {
      return
    }
    const data = {type, value}
    if (index === -1) {
      fireEvent(this, 'edit:action', {action: 'addAttribute', data})
    } else {
      fireEvent(this, 'edit:action', {action: 'updateAttribute', data, index})
    }
  }

  // Clicks on links, checkboxes, buttons and selected text don't edit
  _handleDescriptionClick(e) {
    if (!this.canEdit) {
      return
    }
    const interactive = e
      .composedPath()
      .some(el => ['A', 'INPUT', 'BUTTON', 'LABEL'].includes(el.tagName))
    const selection = window.getSelection?.()
    if (interactive || (selection && !selection.isCollapsed)) {
      return
    }
    this._handleEditNote()
  }

  // Checking an item saves the note with only that mark swapped. The
  // checkboxes are off until the note is reloaded.
  async _handleChecklistToggle(e) {
    e.stopPropagation()
    const note = taskNote(this.source)
    const {index, checked, total} = e.detail
    if (
      !note ||
      !this.canEdit ||
      this._pendingText !== null ||
      checklistItems(note.text?.string).length !== total
    ) {
      this.requestUpdate()
      return
    }
    const text = toggleChecklistItem(note.text, index, checked)
    this._pendingText = text
    const saved = await this.saveNote({...note, text})
    if (!saved) {
      this._pendingText = null
    }
  }

  _handleEditorKeyDown(e) {
    if (e.key === 'Escape') {
      e.stopPropagation()
      this._handleCancelNote()
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault()
      this._handleSaveNote()
    }
  }

  _handleEditGallery() {
    this._editingGallery = !this._editingGallery
  }

  async _handleEditNote() {
    this._editingNote = true
    await this.updateComplete
    this.renderRoot.querySelector('grampsjs-editor')?.focus?.()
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
    this.renderRoot.querySelector('grampsjs-editor')?.discardDraft()
    this._editingNote = false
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
