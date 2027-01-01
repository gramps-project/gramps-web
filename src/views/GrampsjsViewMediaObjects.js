/*
Medias list view
*/

import {html, css, nothing} from 'lit'
import {
  mdiViewList,
  mdiViewGrid,
  mdiSortAscending,
  mdiSortDescending,
  mdiFolderOutline,
  mdiFolder,
  mdiCheck,
  mdiChevronRight,
} from '@mdi/js'
import {GrampsjsViewObjectsBase} from './GrampsjsViewObjectsBase.js'
import {
  fireEvent,
  prettyTimeDiffTimestamp,
  filterCounts,
  clickKeyHandler,
} from '../util.js'
import {
  associationsFilter,
  mimeFilter,
  objectTypeFilter,
  privacyFilter,
  tagFilter,
  textFilter,
  yearsFilter,
} from '../filterDefinitions.js'
import {renderPrivacyIcon} from '../objectRender.js'
import {
  MEDIA_GROUPINGS,
  NO_GROUPING,
  REST_KEY,
  groupDataRequests,
  groupMedia,
} from '../mediaGrouping.js'
import '../components/GrampsjsIcon.js'
import '../components/GrampsjsTooltip.js'
import '../components/GrampsjsTagChips.js'
import './GrampsjsViewMediaLightbox.js'
import '@material/web/select/filled-select'
import '@material/web/select/select-option'
import '@material/web/menu/menu.js'
import '@material/web/menu/menu-item.js'
import '@material/web/iconbutton/icon-button.js'
import '@material/web/checkbox/checkbox.js'

export class GrampsjsViewMediaObjects extends GrampsjsViewObjectsBase {
  static get styles() {
    return [
      super.styles,
      css`
        .view-switcher {
          display: flex;
          align-items: center;
        }

        .sort-control {
          display: flex;
          align-items: center;
          gap: 4px;
        }

        .sort-control md-filled-select {
          min-width: 180px;
          --md-filled-select-text-field-container-color: transparent;
          --md-filled-select-text-field-container-height: 40px;
          --md-filled-select-text-field-top-space: 0px;
          --md-filled-select-text-field-bottom-space: 0px;
        }

        /* Gallery (grid) view */

        .gallery {
          display: grid;
          grid-template-columns: repeat(
            auto-fill,
            minmax(max(100px, 15%), 1fr)
          );
          gap: 4px;
          margin-top: 24px;
        }

        .tile {
          position: relative;
          cursor: pointer;
          border-radius: 6px;
          overflow: hidden;
          aspect-ratio: 1;
        }

        .tile:focus-visible {
          outline: 2px solid var(--mdc-theme-primary);
          outline-offset: 2px;
        }

        .tile grampsjs-img {
          display: block;
          width: 100%;
          height: 100%;
          transition: transform 0.1s ease-in-out;
        }

        .tile.selected {
          background-color: var(
            --md-sys-color-secondary-container,
            var(--grampsjs-color-shade-240)
          );
        }

        .tile.selected grampsjs-img {
          transform: scale(0.88);
          border-radius: 4px;
          overflow: hidden;
        }

        .tile-check {
          position: absolute;
          top: 6px;
          left: 6px;
          display: flex;
          border-radius: 4px;
          background-color: var(--grampsjs-color-shade-255);
          pointer-events: none;
        }

        .tile-check md-checkbox,
        .batch-toolbar md-checkbox,
        .media-list-item md-checkbox {
          --md-checkbox-outline-color: var(--grampsjs-body-font-color-30);
          --md-checkbox-hover-outline-color: var(--grampsjs-body-font-color-50);
        }

        .media-list-item md-checkbox {
          flex-shrink: 0;
          pointer-events: none;
        }

        .media-list-item.selected {
          background-color: var(
            --md-sys-color-secondary-container,
            var(--grampsjs-color-shade-240)
          );
        }

        /* List view */

        .media-list {
          margin-top: 20px;
        }

        .media-list-item {
          display: flex;
          align-items: center;
          gap: 16px;
          padding: 8px 4px;
          border-bottom: 1px solid var(--grampsjs-divider-color);
          cursor: pointer;
        }

        .media-list-item:last-child {
          border-bottom: none;
        }

        .media-list-item:hover {
          background-color: var(--grampsjs-color-shade-240);
        }

        .media-list-item:focus-visible {
          outline: 2px solid var(--mdc-theme-primary);
          outline-offset: -2px;
          background-color: var(--grampsjs-color-shade-240);
        }

        .media-list-thumb {
          flex-shrink: 0;
          width: 88px;
          height: 88px;
          border-radius: 4px;
          overflow: hidden;
        }

        .media-list-thumb grampsjs-img {
          display: block;
          width: 100%;
          height: 100%;
        }

        .media-list-content {
          flex: 1;
          min-width: 0;
        }

        /* the lock of private media stays visible after a truncated title */
        .media-list-title {
          display: flex;
          align-items: center;
          gap: 4px;
          margin-bottom: 2px;
        }

        .media-list-title span {
          min-width: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .media-list-title grampsjs-icon {
          flex-shrink: 0;
        }

        .media-list-meta {
          color: var(--grampsjs-text-secondary-color);
          font-size: 14px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .tags-row {
          margin-top: 4px;
        }

        /* Folders */

        .group-control {
          position: relative;
        }

        .group-control md-menu {
          min-width: 180px;
        }

        .breadcrumb {
          display: flex;
          flex-wrap: wrap;
          align-items: center;
          gap: 4px;
          margin-top: 20px;
        }

        /* media and folders with a caption below, in the grid of the gallery */
        .gallery.captioned {
          row-gap: 16px;
        }

        .gallery.captioned > * {
          min-width: 0;
        }

        a.folder {
          color: inherit;
          text-decoration: none;
        }

        .folder-cover {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 2px;
          height: 100%;
        }

        .folder-cover grampsjs-img {
          min-height: 0;
        }

        .gallery a.folder {
          display: block;
        }

        .caption {
          display: flex;
          align-items: flex-start;
          gap: 4px;
          margin-top: 4px;
        }

        .caption span {
          display: -webkit-box;
          -webkit-box-orient: vertical;
          -webkit-line-clamp: 2;
          min-width: 0;
          overflow: hidden;
          overflow-wrap: anywhere;
        }

        .caption-detail {
          min-width: 0;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }

        .caption grampsjs-icon {
          flex-shrink: 0;
        }

        .caption-detail {
          color: var(--grampsjs-text-secondary-color);
          font-size: 14px;
        }

        .group-loading {
          margin-top: 24px;
          color: var(--grampsjs-text-secondary-color);
        }
      `,
    ]
  }

  static get properties() {
    return {
      _lightboxIndex: {type: Number},
      // what the media are grouped by, a key of MEDIA_GROUPINGS
      _groupBy: {type: String},
      // key of the open folder, '' when the folders are listed
      _folderKey: {type: String},
      // the objects the grouping needs besides the media, by request name
      _groupData: {attribute: false},
      _groupError: {type: Boolean},
    }
  }

  constructor() {
    super()
    // position on the current page of the media shown in the lightbox
    this._lightboxIndex = 0
    // 'first' or 'last' while the lightbox waits for the adjacent page
    this._lightboxPending = null
    this._columns = [
      {name: 'Gramps ID', key: 'grampsId', sortKey: 'gramps_id'},
      {name: 'Type', key: 'mime', sortKey: 'mime'},
      {name: 'Description', key: 'desc', sortKey: 'title'},
      {name: 'Date', key: 'date', sortKey: 'date'},
      {name: 'Last changed', key: 'change', sortKey: 'change'},
    ]
    this._objectsName = 'media'
    this._groupBy = NO_GROUPING
    this._folderKey = ''
    this._groupData = {}
    this._groupError = false
    // identifies the group data of one state of the database and language
    this._groupDataId = {}
    this._groupDataLang = ''
    // page of the list of folders, to return to from a folder
    this._foldersPage = 1
    this._foldersCache = null
  }

  get _isGrouped() {
    return !!this._groupBy && this._groupBy !== NO_GROUPING
  }

  // Whether the folders are listed rather than media
  get _showsFolders() {
    return this._isGrouped && !this._folderKey
  }

  get _fetchUrl() {
    return `/api/media/?locale=${
      this.appState.i18n.lang || 'en'
    }&profile=self&keys=gramps_id,mime,desc,change,handle,private,checksum,profile,extended${
      this._isGrouped ? ',date,backlinks&backlinks=true' : ''
    }&extend=tag_list`
  }

  // Grouping needs all media, the folders are paged here
  get _fullUrl() {
    return this._isGrouped
      ? `${this._fetchUrl}&sort=${this._sort}${this._filterQuery}`
      : super._fullUrl
  }

  // The folders, or null until the data for them has loaded
  get _folders() {
    const names = Object.keys(groupDataRequests(this._groupBy, 'en'))
    const rows = this._rawData
    if (
      names.some(name => !(name in this._groupData)) ||
      // still the rows of the plain list
      (rows.length > 0 ? !rows[0].backlinks : this.loading)
    ) {
      return null
    }
    const inputs = [this._groupBy, rows, this._groupData]
    if (!inputs.every((input, i) => input === this._foldersCache?.inputs[i])) {
      this._foldersCache = {inputs, folders: groupMedia(...inputs)}
    }
    return this._foldersCache.folders
  }

  get _folder() {
    return this._folders?.find(folder => folder.key === this._folderKey)
  }

  // The part of a list that is on the current page
  _pageOf(list) {
    const start = (this._page - 1) * this._pageSize
    return list.slice(start, start + this._pageSize)
  }

  get _folderItems() {
    return this._pageOf(this._folder?.items ?? [])
  }

  get _pageRows() {
    if (this._isGrouped) {
      return this._folderItems.map(item => item.media)
    }
    // all media while the plain list loads after grouping
    return this._rawData.slice(0, this._pageSize)
  }

  get _matchCount() {
    return this._isGrouped ? this._folder?.items.length ?? 0 : super._matchCount
  }

  get _lastPage() {
    return this._isGrouped
      ? Math.ceil(this._matchCount / this._pageSize)
      : this._pages
  }

  async _selectAllMatching() {
    if (!this._isGrouped) {
      await super._selectAllMatching()
      return
    }
    this._allMatchingRows = this._folder.items.map(item => item.media)
    this._selectedHandles = this._allMatchingRows.map(row => row.handle)
  }

  // eslint-disable-next-line class-methods-use-this
  _getItemPath(item) {
    return `media/${item.grampsId}`
  }

  // eslint-disable-next-line class-methods-use-this
  _getAddPath() {
    return 'new_media'
  }

  renderContent() {
    return html`
      ${this._renderFilter()}
      ${this._selectionMode ? this._renderBatchToolbar() : ''}
      ${this._showGetStarted
        ? this._renderGetStarted()
        : this._isGrouped
        ? this._renderGrouped()
        : html`${this._galleryView
            ? this.renderAltView()
            : this._renderMediaList()}
          ${this._renderPagination()}`}
      ${this.canAdd ? this.renderFab() : ''}
      <grampsjs-view-media-lightbox
        active
        @lightbox:left="${this._handleLightboxLeft}"
        @lightbox:right="${this._handleLightboxRight}"
        @rect:clicked="${this._handleRectClick}"
        handle="${this._pageRows[this._lightboxIndex]?.handle}"
        ?hideLeftArrow="${this._lightboxIndex === 0 && this._page <= 1}"
        ?hideRightArrow="${this._lightboxIndex >= this._pageRows.length - 1 &&
        this._page >= this._lastPage}"
        .appState="${this.appState}"
      ></grampsjs-view-media-lightbox>
    `
  }

  _renderToolbarTrailing() {
    return html`
      ${this._renderGroupControl()}
      ${this._showsFolders
        ? ''
        : html`<div slot="trailing" class="sort-control">
            ${this._renderSortControl()}
          </div>`}
      <div slot="trailing" class="view-switcher">
        ${this._renderViewButton()}
      </div>
    `
  }

  get filterDefinitions() {
    const _ = s => this._(s)
    return [
      textFilter(_, {label: 'Title', rule: 'HasMedia', numArgs: 4}),
      yearsFilter(_, {
        label: 'Date',
        rule: 'HasMedia',
        index: 3,
        numArgs: 4,
      }),
      mimeFilter(_),
      associationsFilter(_, filterCounts.media),
      tagFilter(_),
      objectTypeFilter(_),
      privacyFilter(_, {rule: 'MediaPrivate'}),
    ]
  }

  _renderSelectPage() {
    const rows = this._pageRows
    const selected = rows.filter(row => this._isSelected(row.handle)).length
    return html`
      <md-checkbox
        ?checked="${selected === rows.length && selected > 0}"
        ?indeterminate="${selected > 0 && selected < rows.length}"
        @change="${this._handleSelectPage}"
        aria-label="${this._('_Select All')}"
      ></md-checkbox>
    `
  }

  _isSelected(handle) {
    return this._selectedHandles.includes(handle)
  }

  _selectedIndices() {
    return this._pageRows
      .map((row, i) => (this._isSelected(row.handle) ? i : -1))
      .filter(i => i >= 0)
  }

  _toggleSelected(index) {
    const indices = this._selectedIndices()
    this._handleSelectionChanged({
      detail: {
        indices: indices.includes(index)
          ? indices.filter(i => i !== index)
          : [...indices, index],
      },
    })
  }

  _handleSelectPage() {
    const rows = this._pageRows
    const allSelected = this._selectedIndices().length === rows.length
    this._handleSelectionChanged({
      detail: {indices: allSelected ? [] : rows.map((_, i) => i)},
    })
  }

  renderAltView() {
    return html`
      <div class="gallery">
        ${this._pageRows.map((row, i) => this._renderTile(row, i))}
      </div>
    `
  }

  _renderMediaList() {
    return html`
      <div class="media-list">
        ${this._pageRows.map((row, i) => this._renderMediaListItem(row, i))}
      </div>
    `
  }

  _renderMediaListItem(row, index, {caption, detail} = {}) {
    if (!row) {
      return ''
    }
    const selected = this._selectionMode && this._isSelected(row.handle)
    return html`
      <div
        class="media-list-item${selected ? ' selected' : ''}"
        role="${this._selectionMode ? 'checkbox' : 'button'}"
        aria-checked="${this._selectionMode ? String(selected) : nothing}"
        tabindex="0"
        @click="${() =>
          this._selectionMode
            ? this._toggleSelected(index)
            : fireEvent(this, 'nav', {path: `media/${row.gramps_id}`})}"
        @keydown="${clickKeyHandler}"
      >
        ${this._selectionMode
          ? html`<md-checkbox
              ?checked="${selected}"
              tabindex="-1"
              aria-hidden="true"
            ></md-checkbox>`
          : ''}
        <div class="media-list-thumb">
          <grampsjs-img
            handle="${row.handle}"
            size="100"
            square
            mime="${row.mime}"
            checksum="${row.checksum}"
          ></grampsjs-img>
        </div>
        <div class="media-list-content">
          <div class="media-list-title">
            <span>${row.desc || row.gramps_id}</span>
            ${renderPrivacyIcon(row.private, this.appState, {inline: false})}
          </div>
          ${[caption, detail]
            .filter(text => text && text !== row.desc)
            .map(text => html`<div class="media-list-meta">${text}</div>`)}
          ${row.profile?.date && row.profile.date !== detail
            ? html`<div class="media-list-meta">${row.profile.date}</div>`
            : ''}
          <div class="media-list-meta">${row.gramps_id}</div>
          <div class="media-list-meta">
            ${this._('Last changed')}:
            ${prettyTimeDiffTimestamp(row.change, this.appState.i18n.lang)}
          </div>
          ${row.extended?.tags?.length
            ? html`<div class="tags-row">
                <grampsjs-tag-chips
                  dense
                  .data="${row.extended.tags}"
                ></grampsjs-tag-chips>
              </div>`
            : ''}
        </div>
      </div>
    `
  }

  _renderSortControl() {
    const sortKey = this._sort ? this._sort.substring(1) : 'change'
    const isAscending = this._sort.startsWith('+')
    return html`
      <md-filled-select
        aria-label="${this._('Sort by')}"
        title="${this._('Sort by')}"
        @change="${this._handleSortKeyChange}"
      >
        ${this._columns
          .filter(col => col.sortKey)
          .map(
            col => html`
              <md-select-option
                value="${col.sortKey}"
                ?selected="${sortKey === col.sortKey}"
              >
                ${this._(col.name)}
              </md-select-option>
            `
          )}
      </md-filled-select>
      <md-icon-button
        id="btn-sort-direction"
        aria-label="${isAscending ? this._('Ascending') : this._('Descending')}"
        @click="${this._toggleSortDirection}"
      >
        <grampsjs-icon
          path="${isAscending ? mdiSortAscending : mdiSortDescending}"
          height="24"
        ></grampsjs-icon>
      </md-icon-button>
      <grampsjs-tooltip for="btn-sort-direction" .appState="${this.appState}">
        ${isAscending ? this._('Ascending') : this._('Descending')}
      </grampsjs-tooltip>
    `
  }

  _handleSortKeyChange(e) {
    this._page = 1
    const direction = this._sort.startsWith('-') ? '-' : '+'
    this._sort = `${direction}${e.target.value}`
  }

  _toggleSortDirection() {
    this._page = 1
    const direction = this._sort.startsWith('+') ? '-' : '+'
    this._sort = `${direction}${this._sort.substring(1)}`
  }

  _renderTile(row, index) {
    if (!row) {
      return ''
    }
    const selected = this._selectionMode && this._isSelected(row.handle)
    return html`
      <div
        class="tile${selected ? ' selected' : ''}"
        role="${this._selectionMode ? 'checkbox' : 'button'}"
        aria-checked="${this._selectionMode ? String(selected) : nothing}"
        aria-label="${row.desc || row.gramps_id}"
        tabindex="0"
        @click="${() => this._handleTileClick(index)}"
        @keydown="${clickKeyHandler}"
      >
        <grampsjs-img
          handle="${row.handle}"
          size="300"
          square
          mime="${row.mime}"
          checksum="${row.checksum}"
        ></grampsjs-img>
        ${this._selectionMode
          ? html`<div class="tile-check">
              <md-checkbox
                ?checked="${selected}"
                tabindex="-1"
                aria-hidden="true"
              ></md-checkbox>
            </div>`
          : ''}
      </div>
    `
  }

  _handleTileClick(index) {
    if (this._selectionMode) {
      this._toggleSelected(index)
      return
    }
    this._lightboxIndex = index
    this.renderRoot.querySelector('grampsjs-view-media-lightbox')?.open()
  }

  // At either end of the page, the lightbox moves on to the adjacent page
  _handleLightboxLeft(e) {
    if (e.detail?.id !== 'gallery-lightbox' || this._lightboxPending) return
    if (this._lightboxIndex > 0) {
      this._lightboxIndex -= 1
    } else if (this._page > 1) {
      this._page -= 1
      this._showOnNewPage('last')
    }
  }

  _handleLightboxRight(e) {
    if (e.detail?.id !== 'gallery-lightbox' || this._lightboxPending) return
    if (this._lightboxIndex < this._pageRows.length - 1) {
      this._lightboxIndex += 1
    } else if (this._page < this._lastPage) {
      this._page += 1
      this._showOnNewPage('first')
    }
  }

  // Shows the first or last media of the page in the lightbox, once the page
  // has loaded. The pages of a folder are there already.
  _showOnNewPage(position) {
    if (this._isGrouped) {
      this._lightboxIndex = position === 'first' ? 0 : this._pageRows.length - 1
    } else {
      this._lightboxPending = position
    }
  }

  // Picks the media on a newly loaded page before it renders, so the
  // lightbox never receives the handle at the previous index
  willUpdate(changed) {
    super.willUpdate(changed)
    this._updateLocation()
    // the adjacent page has loaded, or failed to load
    if (this._lightboxPending && changed.has('loading') && !this.loading) {
      this._lightboxIndex =
        this._lightboxPending === 'first' ? 0 : this._pageRows.length - 1
      this._lightboxPending = null
    }
  }

  _handleRectClick(e) {
    fireEvent(this, 'nav', {path: e.detail.target})
  }

  // Takes the grouping and the open folder from the path, such as
  // `medialist/source/<handle>`. Without them, the grouping is a setting.
  _updateLocation() {
    const {path, settings} = this.appState ?? {}
    // the path of another page while this view is hidden
    if (path?.page !== 'medialist') {
      return
    }
    const [fromPath, saved] = [path.pageId, settings?.mediaGroupBy].map(key =>
      Object.hasOwn(MEDIA_GROUPINGS, key ?? '') ? key : ''
    )
    const groupBy = fromPath || saved || NO_GROUPING
    const folderKey = fromPath && groupBy !== NO_GROUPING ? path.pageId2 : ''
    if (groupBy === this._groupBy && folderKey === this._folderKey) {
      return
    }
    const sameGrouping = groupBy === this._groupBy
    if (this._showsFolders) {
      this._foldersPage = this._page
    }
    this._page = sameGrouping && !folderKey ? this._foldersPage : 1
    this._groupBy = groupBy
    this._folderKey = folderKey
    this._lightboxIndex = 0
    this._selectionMode = false
    this._clearSelection()
  }

  updated(changed) {
    super.updated(changed)
    if (changed.has('_groupBy')) {
      this._loadGroupData()
    }
  }

  _fetchData() {
    super._fetchData()
    this._loadGroupData()
  }

  handleUpdateStaleData() {
    this._resetGroupData()
    super.handleUpdateStaleData()
  }

  _resetGroupData() {
    this._groupData = {}
    this._groupDataId = {}
  }

  // Fetches the objects the grouping needs. They are kept until the database
  // or the language changes.
  _loadGroupData() {
    const lang = this.appState.i18n.lang || 'en'
    if (lang !== this._groupDataLang) {
      this._groupDataLang = lang
      this._resetGroupData()
    }
    this._groupError = false
    const id = this._groupDataId
    Object.entries(groupDataRequests(this._groupBy, lang))
      .filter(([name]) => !(name in id))
      .forEach(async ([name, url]) => {
        id[name] = 'requested'
        const data = await this.appState.apiGet(url)
        if (id !== this._groupDataId) {
          return
        }
        if ('data' in data) {
          this._groupData = {...this._groupData, [name]: data.data}
        } else {
          delete id[name]
          this._groupError = true
          fireEvent(this, 'grampsjs:error', {message: data.error})
        }
      })
  }

  _setGroupBy(groupBy) {
    this.appState.updateSettings({mediaGroupBy: groupBy})
    if (this.appState.path.pageId) {
      fireEvent(this, 'nav', {path: 'medialist'})
    }
  }

  _renderGroupControl() {
    return html`
      <div slot="trailing" class="group-control">
        <md-icon-button
          id="btn-group"
          aria-label="${this._('Group by')}"
          @click="${() => {
            const menu = this.renderRoot.getElementById('group-menu')
            menu.open = !menu.open
          }}"
        >
          <grampsjs-icon
            path="${mdiFolderOutline}"
            height="24"
            color="${this._isGrouped
              ? 'var(--grampsjs-color-icon-selected)'
              : 'var(--grampsjs-color-icon-default)'}"
          ></grampsjs-icon>
        </md-icon-button>
        <grampsjs-tooltip for="btn-group" .appState="${this.appState}"
          >${this._('Group by')}</grampsjs-tooltip
        >
        <md-menu id="group-menu" anchor="btn-group" positioning="fixed">
          ${Object.entries(MEDIA_GROUPINGS).map(
            ([key, {label}]) => html`
              <md-menu-item @click="${() => this._setGroupBy(key)}">
                <div slot="headline">${this._(label)}</div>
                ${key === this._groupBy
                  ? html`<grampsjs-icon
                      slot="end"
                      path="${mdiCheck}"
                      color="var(--md-sys-color-primary)"
                      height="20"
                      width="20"
                    ></grampsjs-icon>`
                  : ''}
              </md-menu-item>
            `
          )}
        </md-menu>
      </div>
    `
  }

  // the folders are not objects that can be selected
  _renderSelectButton() {
    return this._showsFolders ? '' : super._renderSelectButton()
  }

  _folderTitle({key, title}) {
    return key === REST_KEY ? this._(title) : title
  }

  _renderGrouped() {
    const folders = this._folders
    if (!folders) {
      return this.error || this._groupError
        ? ''
        : html`<div class="group-loading" role="status">
            ${this._('Loading items...')}
          </div>`
    }
    return this._folderKey ? this._renderFolder() : this._renderFolders(folders)
  }

  _renderFolders(folders) {
    const shown = this._pageOf(folders)
    return html`
      ${this._galleryView
        ? html`<div class="gallery captioned">
            ${shown.map(folder => this._renderFolderTile(folder))}
          </div>`
        : html`<div class="media-list">
            ${shown.map(folder => this._renderFolderListItem(folder))}
          </div>`}
      ${this._renderPages(folders.length)}
    `
  }

  _folderHref(folder) {
    return `/medialist/${this._groupBy}/${encodeURIComponent(folder.key)}`
  }

  // a thumbnail as in the gallery, which reuses the cached thumbnails
  // eslint-disable-next-line class-methods-use-this
  _renderThumb(media, size = 300) {
    return html`<grampsjs-img
      handle="${media.handle}"
      size="${size}"
      square
      mime="${media.mime}"
      checksum="${media.checksum}"
    ></grampsjs-img>`
  }

  _renderFolderTile(folder) {
    const {cover} = folder
    const title = this._folderTitle(folder)
    return html`
      <a class="folder" href="${this._folderHref(folder)}">
        <div class="tile">
          ${cover.length >= 4
            ? html`<div class="folder-cover">
                ${cover.map(media => this._renderThumb(media))}
              </div>`
            : this._renderThumb(cover[0])}
        </div>
        <div class="caption" title="${title}">
          <grampsjs-icon
            path="${mdiFolder}"
            color="var(--grampsjs-color-icon-default)"
            height="18"
            width="18"
          ></grampsjs-icon>
          <span>${title}</span>
        </div>
        <div class="caption-detail">
          ${this._('%s media', folder.items.length)}
        </div>
      </a>
    `
  }

  _renderFolderListItem(folder) {
    return html`
      <a class="folder media-list-item" href="${this._folderHref(folder)}">
        <div class="media-list-thumb">
          ${this._renderThumb(folder.cover[0], 100)}
        </div>
        <div class="media-list-content">
          <div class="media-list-title">
            <grampsjs-icon
              path="${mdiFolder}"
              color="var(--grampsjs-color-icon-default)"
              height="20"
              width="20"
            ></grampsjs-icon>
            <span>${this._folderTitle(folder)}</span>
          </div>
          <div class="media-list-meta">
            ${this._('%s media', folder.items.length)}
          </div>
        </div>
      </a>
    `
  }

  _renderFolder() {
    const folder = this._folder
    const {label} = MEDIA_GROUPINGS[this._groupBy]
    const items = this._folderItems
    return html`
      <nav class="breadcrumb">
        <a href="/medialist/${this._groupBy}">${this._(label)}</a>
        <grampsjs-icon
          path="${mdiChevronRight}"
          height="18"
          width="18"
          color="var(--grampsjs-color-icon-default)"
        ></grampsjs-icon>
        <span aria-current="page"
          >${folder ? this._folderTitle(folder) : ''}</span
        >
      </nav>
      ${this._galleryView
        ? html`<div class="gallery captioned">
            ${items.map(
              ({media, caption, detail}, i) => html`<div>
                ${this._renderTile(media, i)}
                <div class="caption" title="${caption}">
                  <span>${caption}</span>
                </div>
                <div class="caption-detail" title="${detail}">${detail}</div>
              </div>`
            )}
          </div>`
        : html`<div class="media-list">
            ${items.map((item, i) =>
              this._renderMediaListItem(item.media, i, item)
            )}
          </div>`}
      ${this._renderPages(this._matchCount)}
    `
  }

  _renderPages(total) {
    return html`
      <grampsjs-pagination
        page="${this._page}"
        pages="${Math.ceil(total / this._pageSize)}"
        total="${total}"
        pageSize="${this._pageSize}"
        @page:changed="${this._handleFolderPageChanged}"
        .appState="${this.appState}"
      ></grampsjs-pagination>
    `
  }

  _handleFolderPageChanged(e) {
    this._clearSelection()
    this._handlePageChanged(e)
  }

  // the view mode is a setting of the browser, shared by all trees
  get _galleryView() {
    return this.appState?.settings?.mediaView !== 'list'
  }

  _setGalleryView(gallery) {
    this.appState.updateSettings({mediaView: gallery ? 'gallery' : 'list'})
  }

  _renderViewButton() {
    const activeColor = 'var(--grampsjs-color-icon-selected)'
    const inactiveColor = 'var(--grampsjs-color-icon-default)'
    return html`
      <md-icon-button
        id="btn-view-grid"
        aria-label="${this._('Gallery view')}"
        @click="${() => this._setGalleryView(true)}"
      >
        <grampsjs-icon
          path="${mdiViewGrid}"
          height="28"
          color="${this._galleryView ? activeColor : inactiveColor}"
        ></grampsjs-icon>
      </md-icon-button>
      <grampsjs-tooltip for="btn-view-grid" .appState="${this.appState}">
        ${this._('Gallery view')}
      </grampsjs-tooltip>
      <md-icon-button
        id="btn-view-list"
        aria-label="${this._('List view')}"
        @click="${() => this._setGalleryView(false)}"
      >
        <grampsjs-icon
          path="${mdiViewList}"
          height="28"
          color="${!this._galleryView ? activeColor : inactiveColor}"
        ></grampsjs-icon>
      </md-icon-button>
      <grampsjs-tooltip for="btn-view-list" .appState="${this.appState}">
        ${this._('List view')}
      </grampsjs-tooltip>
    `
  }

  get canAdd() {
    // to add a media object, we need edit permissions since we first upload a file,
    // then add metadata
    return this.appState.permissions.canAdd && this.appState.permissions.canEdit
  }

  // eslint-disable-next-line class-methods-use-this
  _formatRow(row) {
    return {
      grampsId: row.gramps_id,
      mime: row.mime,
      desc: row.desc,
      change: prettyTimeDiffTimestamp(row.change, this.appState.i18n.lang),
    }
  }
}

window.customElements.define(
  'grampsjs-view-media-objects',
  GrampsjsViewMediaObjects
)
