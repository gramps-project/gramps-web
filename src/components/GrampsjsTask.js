/*
The page of a task, edited in place. The content is on the left: title,
description with its checklist, linked objects, attachments and history. A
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
  mdiContentCopy,
  mdiDelete,
  mdiDotsVertical,
  mdiLock,
  mdiLockOpenVariant,
} from '@mdi/js'
import {
  PRIORITY_ICONS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  priorityLabel,
  statusIcon,
  taskAttribute,
  taskNote,
} from '../taskConstants.js'
import {
  checklistItems,
  checklistProgress,
  toggleChecklistItem,
} from '../taskChecklist.js'
import {lastHistoryEntry, userDisplayName} from '../taskHistory.js'
import {taskNeighbours} from '../taskNav.js'
import {tagColorToCss} from '../color.js'
import {sharedStyles} from '../SharedStyles.js'

import '@material/web/button/filled-button.js'
import '@material/web/button/outlined-button.js'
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

// the entries of the history shown before "Show all"
const HISTORY_SHOWN = 8

export class GrampsjsTask extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        :host {
          display: block;
          --task-border: var(--grampsjs-body-font-color-10);
          --task-hover: var(--grampsjs-body-font-color-5, rgba(0, 0, 0, 0.05));
          --task-secondary: var(--grampsjs-text-secondary-color);
        }

        .header {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 8px;
          min-height: 44px;
          margin: 8px 0 16px;
        }

        .header .spacer {
          flex-grow: 1;
        }

        #private {
          display: inline-flex;
          color: var(--task-secondary);
        }

        .position {
          color: var(--task-secondary);
          font-size: 14px;
          margin-right: 4px;
        }

        md-icon-button.nav {
          --md-icon-button-icon-size: 20px;
          --md-icon-button-state-layer-height: 36px;
          --md-icon-button-state-layer-width: 36px;
          width: 36px;
          height: 36px;
          border: 1px solid var(--task-border);
          border-radius: 10px;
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
          flex: 999 1 420px;
          min-width: 0;
          display: flex;
          flex-direction: column;
          gap: 28px;
        }

        aside {
          flex: 0 0 300px;
          box-sizing: border-box;
          max-width: 100%;
          border: 1px solid var(--task-border);
          border-radius: 16px;
          padding: 8px;
          display: flex;
          flex-direction: column;
          gap: 2px;
          position: sticky;
          top: calc(var(--grampsjs-app-bar-height, 64px) + 16px);
        }

        @media (max-width: 900px) {
          .layout {
            flex-direction: column-reverse;
            align-items: stretch;
          }

          aside {
            position: static;
            flex-basis: auto;
          }
        }

        h2.title {
          margin: 0;
          font-size: 26px;
          line-height: 1.3;
          font-weight: 500;
          overflow-wrap: anywhere;
        }

        .meta {
          margin-top: 6px;
          color: var(--task-secondary);
          font-size: 13px;
        }

        section {
          display: flex;
          flex-direction: column;
          gap: 10px;
          min-width: 0;
        }

        .section-heading {
          display: flex;
          align-items: center;
          gap: 10px;
          min-height: 32px;
        }

        .section-heading h3 {
          margin: 0;
          font-size: 13px;
          font-weight: 600;
          color: var(--task-secondary);
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }

        .section-heading .spacer {
          flex-grow: 1;
        }

        .progress {
          display: flex;
          align-items: center;
          gap: 8px;
          font-size: 12px;
          color: var(--task-secondary);
        }

        .progress-bar {
          width: 120px;
          max-width: 30vw;
          height: 6px;
          border-radius: 3px;
          background: var(--task-border);
          overflow: hidden;
        }

        .progress-bar div {
          height: 100%;
          background: var(--grampsjs-task-done-solid, #2e7d32);
        }

        .description {
          position: relative;
          border-radius: 12px;
          padding: 4px 10px;
          margin-left: -10px;
          --grampsjs-note-font-size: 15px;
          --grampsjs-note-line-height: 1.6em;
        }

        .description.editable {
          cursor: text;
        }

        .description.editable:hover {
          background: var(--task-hover);
        }

        .sr-only-focusable {
          position: absolute;
          right: 4px;
          top: 4px;
          opacity: 0;
          pointer-events: none;
        }

        .sr-only-focusable:focus-within {
          opacity: 1;
          pointer-events: auto;
        }

        .placeholder {
          font: inherit;
          text-align: left;
          padding: 12px;
          border: 1px dashed var(--grampsjs-body-font-color-20);
          border-radius: 12px;
          background: transparent;
          color: var(--task-secondary);
          cursor: pointer;
        }

        .controls {
          display: flex;
          gap: 8px;
          margin-top: 8px;
        }

        .links {
          display: flex;
          flex-wrap: wrap;
          gap: 8px;
        }

        a.link-chip {
          display: inline-flex;
          align-items: center;
          gap: 8px;
          min-height: 36px;
          max-width: 100%;
          box-sizing: border-box;
          padding: 0 12px 0 8px;
          border: 1px solid var(--task-border);
          border-radius: 10px;
          text-decoration: none;
          color: var(--grampsjs-body-font-color);
        }

        a.link-chip:hover {
          background: var(--task-hover);
        }

        .link-type {
          display: inline-flex;
          align-items: center;
          gap: 4px;
          font-size: 11px;
          font-weight: 600;
          color: var(--md-sys-color-primary);
          text-transform: uppercase;
          letter-spacing: 0.03em;
          flex-shrink: 0;
        }

        .link-label {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          min-width: 0;
        }

        .link-id {
          font-size: 12px;
          color: var(--task-secondary);
          flex-shrink: 0;
        }

        .history {
          border-top: 1px solid var(--task-border);
          padding-top: 20px;
        }

        .history-entry {
          font-size: 14px;
          display: flex;
          gap: 10px;
          align-items: flex-start;
        }

        .history-entry .body {
          display: flex;
          flex-direction: column;
          gap: 2px;
          padding-top: 2px;
          min-width: 0;
          overflow-wrap: anywhere;
        }

        #btn-history-all {
          align-self: flex-start;
        }

        .history-entry .when {
          font-size: 12px;
          color: var(--task-secondary);
        }

        .prop-row {
          display: flex;
          align-items: center;
          gap: 10px;
          width: 100%;
          min-height: 40px;
          box-sizing: border-box;
          padding: 0 10px;
          border: 0;
          border-radius: 10px;
          background: transparent;
          font: inherit;
          font-size: 14px;
          color: var(--grampsjs-body-font-color);
          text-align: left;
        }

        button.prop-row {
          cursor: pointer;
        }

        button.prop-row:hover,
        button.prop-row[aria-expanded='true'] {
          background: var(--task-hover);
        }

        .prop-label {
          flex: 0 0 96px;
          color: var(--task-secondary);
          font-size: 13px;
        }

        .prop-value {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-grow: 1;
          min-width: 0;
          font-weight: 500;
        }

        .prop-value .text {
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .prop-value .none {
          color: var(--task-secondary);
          font-weight: 400;
        }

        .divider {
          height: 1px;
          background: var(--task-border);
          margin: 6px 4px;
        }

        .tags {
          display: flex;
          flex-wrap: wrap;
          gap: 6px;
          padding: 6px 10px 8px;
        }

        .tag {
          display: inline-flex;
          align-items: center;
          gap: 2px;
          font-size: 12px;
          padding: 4px 10px;
          border-radius: 12px;
          color: var(--tag-color);
          background: color-mix(
            in srgb,
            var(--tag-color) 14%,
            var(--md-sys-color-surface)
          );
        }

        .tag button {
          display: inline-flex;
          border: 0;
          padding: 0;
          margin: 0 -4px 0 2px;
          background: transparent;
          color: inherit;
          cursor: pointer;
          border-radius: 50%;
        }

        .tag-add {
          font: inherit;
          font-size: 12px;
          padding: 4px 10px;
          border-radius: 12px;
          border: 1px dashed var(--grampsjs-body-font-color-30);
          background: transparent;
          color: var(--task-secondary);
          cursor: pointer;
        }

        button:focus-visible,
        a:focus-visible {
          outline: 2px solid var(--md-sys-color-primary);
          outline-offset: 2px;
        }

        .danger {
          --md-menu-item-label-text-color: var(
            --grampsjs-alert-error-font-color
          );
        }
      `,
    ]
  }

  static get properties() {
    return {
      source: {type: Object},
      // the description note as HTML with links to object pages
      noteHtml: {type: String},
      // the entries of taskHistory(), or null if the history is not shown
      history: {type: Array},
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
      _showAllHistory: {type: Boolean},
    }
  }

  constructor() {
    super()
    this.source = {}
    this.noteHtml = ''
    this.history = null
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
    this._showAllHistory = false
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
      this._showAllHistory = false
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
          <div>
            <h2 class="title">
              <grampsjs-editable-title
                .value="${this.source.title}"
                prop="title"
                required
                ?editable="${this.canEdit}"
                .appState="${this.appState}"
              ></grampsjs-editable-title>
            </h2>
            ${this._renderMeta()}
          </div>
          ${this._renderDescription()} ${this._renderLinks()}
          ${this._renderAttachments()} ${this._renderHistory()}
        </article>
        ${this._renderProperties()}
      </div>
      ${this._renderDeleteDialog()} ${this._dialogContent}
    `
  }

  // position in the list, previous and next, Done and the menu
  _renderHeader() {
    const {position, total, prev, next} = this._neighbours
    const done = this._status === 'Done'
    return html`
      <div class="header">
        ${position > 0
          ? html`
              <span class="position"
                >${this._('%s of %s', position, total)}</span
              >
              <md-icon-button
                class="nav"
                id="btn-prev"
                ?disabled="${!prev}"
                aria-label="${this._('Previous task (k)')}"
                @click="${() => this._navigate(prev)}"
              >
                <grampsjs-icon path="${mdiChevronUp}"></grampsjs-icon>
              </md-icon-button>
              <grampsjs-tooltip for="btn-prev" .appState="${this.appState}"
                >${this._('Previous task (k)')}</grampsjs-tooltip
              >
              <md-icon-button
                class="nav"
                id="btn-next"
                ?disabled="${!next}"
                aria-label="${this._('Next task (j)')}"
                @click="${() => this._navigate(next)}"
              >
                <grampsjs-icon path="${mdiChevronDown}"></grampsjs-icon>
              </md-icon-button>
              <grampsjs-tooltip for="btn-next" .appState="${this.appState}"
                >${this._('Next task (j)')}</grampsjs-tooltip
              >
            `
          : ''}
        <span class="spacer"></span>
        ${this.source.private
          ? html`<span
              id="private"
              role="img"
              aria-label="${this._('Record is private')}"
              title="${this._('Record is private')}"
              ><grampsjs-icon
                path="${mdiLock}"
                color="currentColor"
                height="18"
                width="18"
              ></grampsjs-icon
            ></span>`
          : ''}
        ${this.canEdit
          ? done
            ? html`<md-outlined-button
                id="btn-done"
                @click="${() => this._setStatus('Open')}"
                >${this._('Reopen')}</md-outlined-button
              >`
            : html`<md-filled-button
                id="btn-done"
                @click="${() => this._setStatus('Done')}"
              >
                <grampsjs-icon
                  slot="icon"
                  path="${mdiCheck}"
                  color="currentColor"
                ></grampsjs-icon>
                ${this._('Done')}
              </md-filled-button>`
          : ''}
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
          ${this._renderMoreMenu()}
        </span>
      </div>
    `
  }

  _renderMoreMenu() {
    const isPrivate = Boolean(this.source.private)
    return html`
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
        <md-menu-item data-value="copy">
          <grampsjs-icon slot="start" path="${mdiContentCopy}"></grampsjs-icon>
          <div slot="headline">${this._('Copy link')}</div>
        </md-menu-item>
        <md-menu-item data-value="source">
          <grampsjs-icon
            slot="start"
            path="${objectIconPath.source}"
          ></grampsjs-icon>
          <div slot="headline">${this._('Open as source')}</div>
        </md-menu-item>
        ${this.canEdit
          ? html`
              <md-menu-item data-value="private">
                <grampsjs-icon
                  slot="start"
                  path="${isPrivate ? mdiLockOpenVariant : mdiLock}"
                ></grampsjs-icon>
                <div slot="headline">
                  ${isPrivate ? this._('Make public') : this._('Make private')}
                </div>
              </md-menu-item>
              <md-menu-item data-value="delete" class="danger">
                <grampsjs-icon
                  slot="start"
                  path="${mdiDelete}"
                  color="var(--grampsjs-alert-error-font-color)"
                ></grampsjs-icon>
                <div slot="headline">${this._('_Delete')}</div>
              </md-menu-item>
            `
          : ''}
      </md-menu>
    `
  }

  // who changed the task last, if the history is known
  _renderMeta() {
    const last = lastHistoryEntry(this.history ?? [])
    if (!last?.user) {
      return ''
    }
    return html`<div class="meta">
      ${this._(
        'Last changed by %s %s',
        userDisplayName(last.user),
        prettyTimeDiffTimestamp(last.timestamp, this._lang)
      )}
    </div>`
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
          ${total > 0 && !this._editingNote
            ? html`<span class="progress">
                ${this._('%s of %s', done, total)}
                <span
                  class="progress-bar"
                  role="progressbar"
                  aria-label="${this._('Checklist')}"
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
          <md-filled-button
            id="btn-save-note"
            ?disabled="${this._savingNote}"
            @click="${this._handleSaveNote}"
            >${this._('_Save')}</md-filled-button
          >
          <md-text-button
            id="btn-cancel-note"
            ?disabled="${this._savingNote}"
            @click="${this._handleCancelNote}"
            >${this._('Cancel')}</md-text-button
          >
        </div>
      `
    }
    if (!note) {
      return html`<button
        type="button"
        class="placeholder"
        id="btn-add-note"
        @click="${this._handleEditNote}"
      >
        ${this._('Add a description')}
      </button>`
    }
    // Clicking the text edits it; links and checkboxes keep their own
    // clicks. The button that does the same by keyboard shows on focus.
    /* eslint-disable lit-a11y/click-events-have-key-events */
    return html`
      <div
        class="${classMap({description: true, editable: this.canEdit})}"
        title="${this.canEdit ? this._('Click to edit') : nothing}"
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
        ${this.canEdit
          ? html`<span class="sr-only-focusable">
              <md-text-button
                id="btn-edit-note"
                @click="${this._handleEditNote}"
                >${this._('Edit description')}</md-text-button
              >
            </span>`
          : ''}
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
              <a
                class="link-chip"
                href="/${link.objectType}/${link.grampsId}"
                title="${link.label || link.grampsId}"
              >
                <span class="link-type">
                  <grampsjs-icon
                    path="${objectIconPath[link.objectType]}"
                    color="currentColor"
                    height="16"
                    width="16"
                  ></grampsjs-icon>
                  ${this._(objectTypeSingular[link.objectType])}
                </span>
                ${link.label
                  ? html`<span class="link-label">${link.label}</span>`
                  : ''}
                <span class="link-id">${link.grampsId}</span>
              </a>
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
          <span class="spacer"></span>
          ${this.canEdit
            ? html`<md-text-button
                id="btn-edit-gallery"
                @click="${this._handleEditGallery}"
                >${this._editingGallery
                  ? this._('Done')
                  : this._('Edit')}</md-text-button
              >`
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

  _renderHistory() {
    if (!this.history || this.history.length === 0) {
      return ''
    }
    const hidden = this._showAllHistory
      ? 0
      : Math.max(0, this.history.length - HISTORY_SHOWN)
    const entries = this.history.slice(hidden)
    return html`
      <section class="history" aria-labelledby="h-history">
        <div class="section-heading">
          <h3 id="h-history">${this._('History')}</h3>
        </div>
        ${hidden > 0
          ? html`<md-text-button
              id="btn-history-all"
              @click="${() => {
                this._showAllHistory = true
              }}"
              >${this._('Show %s earlier changes', hidden)}</md-text-button
            >`
          : ''}
        ${entries.map(
          entry => html`
            <div class="history-entry">
              <div class="body">
                <span
                  ><strong
                    >${userDisplayName(entry.user) || this._('Unknown')}</strong
                  >
                  ${entry.text}</span
                >
                <span class="when">${this._formatTime(entry.timestamp)}</span>
              </div>
            </div>
          `
        )}
      </section>
    `
  }

  _renderProperties() {
    const status = this._status
    const priority = priorityLabel(this._priority)
    const created = this._createdTime
    return html`
      <aside aria-label="${this._('Properties')}">
        ${this._renderMenuRow({
          key: 'status',
          label: this._('Status'),
          value: status
            ? html`${this._renderIcon(statusIcon(status, {solid: true}))}
                <span class="text">${this._(status)}</span>`
            : '',
          items: this._statusItems,
          selected: status,
          onSelect: value => this._setStatus(value),
        })}
        ${this._renderMenuRow({
          key: 'priority',
          label: this._('Priority'),
          value: priority
            ? html`${this._renderIcon(PRIORITY_ICONS[priority])}
                <span class="text">${this._(priority)}</span>`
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
          created
            ? html`<span class="text">${this._formatDate(created)}</span>`
            : ''
        )}
        ${this._renderRow(
          this._('Last changed'),
          this.source.change
            ? html`<span
                class="text"
                title="${this._formatTime(this.source.change)}"
                >${prettyTimeDiffTimestamp(
                  this.source.change,
                  this._lang
                )}</span
              >`
            : ''
        )}
        ${this._renderRow(
          this._('ID'),
          html`<span class="text">${this.source.gramps_id}</span>`
        )}
        <div class="divider"></div>
        ${this._renderTags()}
      </aside>
    `
  }

  // A row with a menu for editors, else plain. Items are {value, label, icon}.
  _renderMenuRow({key, label, value, items, selected, onSelect}) {
    const shown = value || html`<span class="none">${this._('None')}</span>`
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
          >${value || html`<span class="none">–</span>`}</span
        >
      </div>
    `
  }

  _renderTags() {
    const tags = (this.source?.extended?.tags ?? []).filter(
      tag => tag?.name && tag.name !== 'ToDo'
    )
    if (tags.length === 0 && !this.canEdit) {
      return ''
    }
    return html`
      <div class="tags" role="group" aria-label="${this._('Tags')}">
        ${tags.map(
          tag => html`
            <span class="tag" style="--tag-color: ${tagColorToCss(tag.color)}"
              >${tag.name}${this.canEdit
                ? html`<button
                    type="button"
                    aria-label="${this._('Remove tag %s', tag.name)}"
                    @click="${() => this._removeTag(tag.handle)}"
                  >
                    <grampsjs-icon
                      path="${mdiClose}"
                      color="currentColor"
                      height="14"
                      width="14"
                    ></grampsjs-icon>
                  </button>`
                : ''}</span
            >
          `
        )}
        ${this.canEdit
          ? html`<button
              type="button"
              class="tag-add"
              id="btn-add-tag"
              @click="${this._handleNewTag}"
            >
              + ${this._('Tag')}
            </button>`
          : ''}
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

  get _createdTime() {
    return (this.history ?? []).find(entry => entry.created)?.timestamp ?? 0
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

  async _handleMoreAction(action) {
    if (action === 'copy') {
      const url = `${window.location.origin}/task/${this.source.gramps_id}`
      try {
        await navigator.clipboard.writeText(url)
        fireEvent(this, 'grampsjs:notification', {
          message: this._('Link copied'),
        })
      } catch {
        fireEvent(this, 'grampsjs:error', {message: this._('Copy failed')})
      }
    } else if (action === 'source') {
      fireEvent(this, 'nav', {path: `source/${this.source.gramps_id}`})
    } else if (action === 'private') {
      fireEvent(this, 'edit:action', {
        action: 'updateProp',
        data: {private: !this.source.private},
      })
    } else if (action === 'delete') {
      this._showDeleteDialog = true
    }
  }

  _setStatus(value) {
    this._setAttribute('Status', value)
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

  _removeTag(handle) {
    fireEvent(this, 'edit:action', {
      action: 'updateProp',
      data: {tag_list: (this.source.tag_list ?? []).filter(h => h !== handle)},
    })
  }

  // Clicks on links, checkboxes, buttons and selected text don't edit
  _handleDescriptionClick(e) {
    if (!this.canEdit) {
      return
    }
    const interactive = e
      .composedPath()
      .some(el =>
        ['A', 'INPUT', 'BUTTON', 'LABEL', 'MD-TEXT-BUTTON'].includes(el.tagName)
      )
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
