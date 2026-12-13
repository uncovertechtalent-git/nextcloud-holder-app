/**
 * Holder: one iframe per Nextcloud app inside one page, kept alive while another app is in front.
 *
 * - The app list comes from the server's navigation API, so every app in the app menu gets a panel.
 * - A click on a link to another app (in the outer page's menus or inside a panel) brings that app's
 *   panel to the front instead of loading a new page. A link to an app's root only shows the panel;
 *   a deep link loads in that panel.
 * - Links to other sites open in a new browser tab.
 * - Inside a panel, the Nextcloud header and the Custom menu side bar are hidden: the outer page
 *   already shows them.
 */
(function () {
	'use strict'

	if (window.top !== window) {
		return // never run the holder inside one of its own panels
	}

	const SELF = 'holder'
	const root = (window.OC && (typeof OC.getRootPath === 'function' ? OC.getRootPath() : OC.webroot)) || ''
	const panels = new Map() // app id -> iframe
	const names = new Map() // app id -> display name
	let current = null

	const FRAME_STYLE = `
		header#header, .cm, .cm-opener { display: none !important; }
		html.cm-always-displayed body { width: 100% !important; left: 0 !important; }
		:root, body {
			--header-height: 0px !important;
			--body-container-margin: 0px !important;
			--body-container-radius: 0px !important;
		}
		body { padding-top: 0 !important; }
	`

	/** The app id and the rest of the path for a URL on this server, or null. */
	function parse(href) {
		let url
		try {
			url = new URL(href, window.location.href)
		} catch (e) {
			return null
		}
		if (url.origin !== window.location.origin) {
			return null
		}
		let path = url.pathname
		if (root && path.startsWith(root + '/')) {
			path = path.slice(root.length)
		}
		path = path.replace(/^\/index\.php(?=\/)/, '')
		const match = path.match(/^\/apps\/([^/?#]+)(\/.*)?$/)
		if (!match) {
			return null
		}
		const rest = match[2] || ''
		return { id: match[1], url, isRoot: (rest === '' || rest === '/') && !url.search && !url.hash }
	}

	function hasPanel(id) {
		return id !== SELF && names.has(id)
	}

	function appRoot(id) {
		return `${root}/apps/${id}/`
	}

	function frameTitle(frame) {
		try {
			return frame.contentDocument.title
		} catch (e) {
			return ''
		}
	}

	function updateTitle() {
		const frame = panels.get(current)
		document.title = frameTitle(frame) || names.get(current) || 'Nextcloud'
	}

	function show(id, deepUrl) {
		let frame = panels.get(id)
		if (!frame) {
			frame = document.createElement('iframe')
			frame.title = names.get(id) || id
			frame.dataset.app = id
			// Talk needs these inside a frame.
			frame.allow = 'camera; microphone; display-capture; fullscreen; autoplay; clipboard-read; clipboard-write'
			frame.addEventListener('load', () => wire(id, frame))
			frame.src = deepUrl || appRoot(id)
			document.getElementById('holder-frames').appendChild(frame)
			panels.set(id, frame)
		} else if (deepUrl) {
			frame.contentWindow.location.href = deepUrl
		}
		for (const [other, f] of panels) {
			f.classList.toggle('holder-front', other === id)
		}
		current = id
		history.replaceState(null, '', '#' + id)
		updateTitle()
		try {
			frame.contentWindow.focus()
		} catch (e) {
			// not loaded yet
		}
	}

	/** Shared click handling for the outer page and every panel. Returns true when it took the click. */
	function handleClick(event, panelId) {
		if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return false
		}
		const link = event.target.closest && event.target.closest('a[href]')
		if (!link || (link.target && link.target !== '_self')) {
			return false
		}
		const href = link.getAttribute('href')
		if (!href || href.startsWith('#') || href.startsWith('javascript:')) {
			return false
		}
		const doc = link.ownerDocument
		const url = new URL(href, doc.baseURI)
		if (url.protocol !== 'http:' && url.protocol !== 'https:') {
			return false
		}
		if (url.origin !== window.location.origin) {
			if (panelId === null) {
				return false // the outer page behaves as normal
			}
			event.preventDefault()
			window.open(url.href, '_blank', 'noopener')
			return true
		}
		const target = parse(url.href)
		if (!target || !hasPanel(target.id) || target.id === panelId) {
			return false
		}
		event.preventDefault()
		event.stopPropagation()
		show(target.id, target.isRoot ? null : target.url.href)
		return true
	}

	/** Runs on every load inside a panel. */
	function wire(id, frame) {
		let doc, loc
		try {
			doc = frame.contentDocument
			loc = frame.contentWindow.location
		} catch (e) {
			return // another origin: nothing to wire
		}
		if (!doc || !loc) {
			return
		}
		// The session ended: log in again at the top level, then come back here.
		if (/\/login$/.test(loc.pathname)) {
			window.location.href = `${root}/login?redirect_url=` + encodeURIComponent(window.location.pathname + '#' + id)
			return
		}
		// Script moved this panel to another app: hand that page to the right panel, step this one back.
		const landed = parse(loc.href)
		if (landed && landed.id !== id && hasPanel(landed.id)) {
			show(landed.id, landed.url.href)
			frame.contentWindow.history.back()
			return
		}
		if (!doc.getElementById('holder-frame-style')) {
			const style = doc.createElement('style')
			style.id = 'holder-frame-style'
			style.textContent = FRAME_STYLE
			;(doc.head || doc.documentElement).appendChild(style)
		}
		if (!doc.documentElement.dataset.holderWired) {
			doc.documentElement.dataset.holderWired = '1'
			doc.addEventListener('click', (event) => handleClick(event, id), true)
		}
		if (id === current) {
			updateTitle()
		}
	}

	async function loadApps() {
		const response = await fetch(`${root}/ocs/v2.php/core/navigation/apps?format=json`, {
			headers: {
				'OCS-APIRequest': 'true',
				Accept: 'application/json',
				requesttoken: (window.OC && OC.requestToken) || '',
			},
			credentials: 'same-origin',
		})
		if (!response.ok) {
			throw new Error('navigation API answered ' + response.status)
		}
		const body = await response.json()
		for (const entry of body.ocs.data) {
			const target = parse(entry.href)
			if (target && !names.has(target.id)) {
				names.set(target.id, entry.name || target.id)
			}
		}
	}

	async function start() {
		const container = document.getElementById('holder-frames')
		if (!container) {
			return
		}
		try {
			await loadApps()
		} catch (e) {
			container.textContent = 'Holder could not read the app list: ' + e.message
			return
		}
		document.addEventListener('click', (event) => handleClick(event, null), true)
		const wanted = window.location.hash.slice(1)
		const first = hasPanel(wanted) ? wanted : hasPanel('files') ? 'files' : [...names.keys()].find(hasPanel)
		if (first) {
			show(first, null)
		}
	}

	if (document.readyState === 'loading') {
		document.addEventListener('DOMContentLoaded', start)
	} else {
		start()
	}
})()
