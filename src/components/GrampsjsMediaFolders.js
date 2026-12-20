/*
A grid of virtual folders of media, each with a preview of its content
*/

import {html, css, LitElement} from 'lit'
import {mdiFolder} from '@mdi/js'

import './GrampsjsIcon.js'
import './GrampsjsImg.js'
import {sharedStyles} from '../SharedStyles.js'
import {GrampsjsAppStateMixin} from '../mixins/GrampsjsAppStateMixin.js'

export class GrampsjsMediaFolders extends GrampsjsAppStateMixin(LitElement) {
  static get styles() {
    return [
      sharedStyles,
      css`
        .folders {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
          gap: 20px 16px;
          margin-top: 24px;
        }

        a {
          display: block;
          min-width: 0;
          border-radius: 12px;
          text-decoration: none;
        }

        a:hover .title {
          text-decoration: underline;
        }

        a:focus-visible {
          outline: 2px solid var(--mdc-theme-primary);
          outline-offset: 2px;
        }

        .cover {
          display: grid;
          gap: 3px;
          aspect-ratio: 1;
          border-radius: 12px;
          overflow: hidden;
          background-color: var(--grampsjs-color-shade-240);
        }

        .cover.four {
          grid-template-columns: 1fr 1fr;
        }

        .name {
          display: flex;
          gap: 8px;
          margin-top: 8px;
        }

        .name grampsjs-icon {
          flex-shrink: 0;
        }

        .title {
          color: var(--grampsjs-body-font-color);
          font-size: 14px;
          font-weight: 500;
          line-height: 20px;
          overflow-wrap: anywhere;
        }

        .count {
          font-size: 12px;
          color: var(--grampsjs-text-secondary-color);
        }
      `,
    ]
  }

  static get properties() {
    return {
      // [{title, href, count, cover}], where cover is a list of media objects
      folders: {type: Array},
    }
  }

  constructor() {
    super()
    this.folders = []
  }

  render() {
    return html`<div class="folders">
      ${this.folders.map(folder => this._renderFolder(folder))}
    </div>`
  }

  _renderFolder({title, href, count, cover}) {
    const four = cover.length >= 4
    return html`
      <a href="${href}">
        <div class="cover${four ? ' four' : ''}">
          ${cover
            .slice(0, four ? 4 : 1)
            .map(
              media => html`<grampsjs-img
                handle="${media.handle}"
                size="${four ? 150 : 300}"
                square
                mime="${media.mime}"
                checksum="${media.checksum}"
              ></grampsjs-img>`
            )}
        </div>
        <div class="name">
          <grampsjs-icon
            path="${mdiFolder}"
            color="var(--mdc-theme-primary)"
            height="20"
            width="20"
          ></grampsjs-icon>
          <div>
            <div class="title">${title}</div>
            <div class="count">${this._('%s media', count)}</div>
          </div>
        </div>
      </a>
    `
  }
}

window.customElements.define('grampsjs-media-folders', GrampsjsMediaFolders)
