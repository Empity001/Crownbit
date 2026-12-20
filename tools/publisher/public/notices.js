/* Crownbit Publisher - pestaña Novedades. Loaded before app.js and uses its helpers (h, icon, api, toast, runJob, state...).
   Two views: the novedades (text with minimal markdown, public/minimd.js) and maintenance (all of the launcher, and each modpack).
   The rules and the file format live in lib/notices.js.

   The launcher 3.10.2 only shows pictures, so each novedad is also drawn as a page (a canvas) with the same text and saved as its image. */

const PAGE = { w: 900, h: 1200, grid: 10 }
const FONTS = { dot: 'Doto', mono: '"Geist Mono","Cascadia Mono",Consolas,monospace', body: '"Segoe UI Variable Text","Segoe UI",system-ui,sans-serif' }
const PALETTE = { paper: '#f1efe8', dim: '#8a8880', red: '#ff5a4d', amber: '#f5a524', pink: '#ff3d8b', ink: '#0b0b0c' }
const SEVERITY_NAMES = { info: 'Normal', important: 'Importante', critical: 'Crítica' }
const SEVERITY_TAGS = { info: ['NORMAL', 'paper'], important: ['IMPORTANTE', 'amber'], critical: ['CRÍTICA', 'red'] }

const nu = {
    data: null, error: null, sub: 'avisos', id: null, draft: null, dirty: false, saving: false, scale: 0.4,
    access: null, accessDirty: false, openPack: null, newAllow: {}, untilFields: {}
}

// ---------------------------------------------------------------- drawing: one function draws the page, on screen and for the image

/** Words wrapped to a width; a word longer than the line is broken. Blank lines are kept. */
function nuWrap(ctx, text, maxWidth) {
    const lines = []
    for (const paragraph of String(text).split('\n')) {
        if (paragraph.trim() === '') { lines.push(''); continue }
        let line = ''
        for (const word of paragraph.split(/\s+/).filter(Boolean)) {
            let candidate = line ? `${line} ${word}` : word
            if (ctx.measureText(candidate).width <= maxWidth) { line = candidate; continue }
            if (line) { lines.push(line); line = '' }
            candidate = word
            while (ctx.measureText(candidate).width > maxWidth && candidate.length > 1) {
                let cut = candidate.length - 1
                while (cut > 1 && ctx.measureText(candidate.slice(0, cut)).width > maxWidth) cut--
                lines.push(candidate.slice(0, cut))
                candidate = candidate.slice(cut)
            }
            line = candidate
        }
        lines.push(line)
    }
    return lines
}

function nuSetFont(ctx, b) {
    const weight = b.font === 'dot' ? 700 : b.type === 'title' ? 700 : 400
    ctx.font = `${weight} ${b.size}px ${FONTS[b.font] || FONTS.body}`
    ctx.letterSpacing = b.font === 'dot' ? '1px' : b.font === 'mono' ? `${Math.round(b.size * 0.08)}px` : '0px'
}

const PAD = 12

/** Draws one piece; returns true when its text does not fit in its box. */
function nuDrawBlock(ctx, b, images, forExport = false) {
    const color = PALETTE[b.color] || PALETTE.paper
    let overflow = false
    ctx.save()
    if (b.type === 'rule') {
        ctx.fillStyle = color
        ctx.fillRect(b.x, b.y + Math.max(0, b.h / 2 - 1), b.w, Math.max(2, Math.min(b.h, 4)))
    } else if (b.type === 'image') {
        const img = b.asset ? images.get(b.asset) : null
        ctx.strokeStyle = 'rgba(241,239,232,.28)'
        ctx.lineWidth = 2
        if (img && img.complete && img.naturalWidth) {
            ctx.save()
            ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip()
            const cover = b.fit !== 'contain'
            const ratio = (cover ? Math.max : Math.min)(b.w / img.naturalWidth, b.h / img.naturalHeight)
            const dw = img.naturalWidth * ratio, dh = img.naturalHeight * ratio
            if (!cover) { ctx.fillStyle = '#141416'; ctx.fillRect(b.x, b.y, b.w, b.h) }
            ctx.drawImage(img, b.x + (b.w - dw) / 2, b.y + (b.h - dh) / 2, dw, dh)
            ctx.restore()
            ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2)
        } else if (!forExport) {
            ctx.fillStyle = '#141416'; ctx.fillRect(b.x, b.y, b.w, b.h)
            ctx.setLineDash([10, 8]); ctx.strokeRect(b.x + 1, b.y + 1, b.w - 2, b.h - 2); ctx.setLineDash([])
            ctx.fillStyle = PALETTE.dim; ctx.font = `400 22px ${FONTS.mono}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
            ctx.fillText(b.asset ? 'Cargando imagen…' : 'Imagen', b.x + b.w / 2, b.y + b.h / 2)
        }
    } else if (b.type === 'box' || b.type === 'tag') {
        const fill = b.type === 'tag' ? color : PALETTE.paper
        ctx.fillStyle = fill; ctx.fillRect(b.x, b.y, b.w, b.h)
        ctx.fillStyle = PALETTE.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
        nuSetFont(ctx, { ...b, font: b.font === 'dot' ? 'dot' : 'mono' })
        const text = String(b.text || '')
        if (ctx.measureText(text).width > b.w - PAD * 2) overflow = true
        ctx.fillText(text, b.x + b.w / 2, b.y + b.h / 2 + 1)
    } else {
        const cw = b.w - PAD * 2, ch = b.h - PAD * 2
        nuSetFont(ctx, b)
        const lh = Math.round(b.size * (b.type === 'title' ? 1.06 : 1.4))
        const columns = b.type === 'text' && b.columns === 2 ? 2 : 1
        const colW = columns === 2 ? (cw - 24) / 2 : cw
        const lines = nuWrap(ctx, b.text || '', colW)
        const perColumn = Math.max(1, Math.floor(ch / lh))
        if (lines.length > perColumn * columns) overflow = true
        ctx.fillStyle = color; ctx.textBaseline = 'top'
        ctx.textAlign = b.align === 'center' ? 'center' : 'left'
        lines.forEach((line, i) => {
            const col = Math.min(columns - 1, Math.floor(i / perColumn)), row = i - col * perColumn
            const x0 = b.x + PAD + col * (colW + 24)
            ctx.fillText(line, b.align === 'center' ? x0 + colW / 2 : x0, b.y + PAD + row * lh)
        })
    }
    ctx.restore()
    return overflow
}

/** The whole page. `images` maps an asset name to a loaded Image. Returns the ids of the pieces whose text does not fit. */
function nuDrawPage(ctx, editor, images, forExport = false) {
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.fillStyle = PALETTE.ink; ctx.fillRect(0, 0, PAGE.w, PAGE.h)
    ctx.fillStyle = 'rgba(241,239,232,.10)'
    for (let x = 9; x < PAGE.w; x += 18) for (let y = 9; y < PAGE.h; y += 18) { ctx.beginPath(); ctx.arc(x, y, 1.15, 0, Math.PI * 2); ctx.fill() }
    ctx.strokeStyle = 'rgba(241,239,232,.22)'; ctx.lineWidth = 2; ctx.strokeRect(9, 9, PAGE.w - 18, PAGE.h - 18)
    ctx.restore()
    const over = new Set()
    for (const b of editor.blocks) if (nuDrawBlock(ctx, b, images, forExport)) over.add(b.id)
    return over
}

// ---------------------------------------------------------------- the page for the launcher 3.10.2

const nuShortDate = (date) => (date ? new Date(`${date}T00:00`).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' }) : '')

function nuNovedadEditor(d) {
    const ctx = document.createElement('canvas').getContext('2d')
    const piece = (id, type, x, y, w, h, extra) => ({ id, type, x, y, w, h, ...extra })
    const [tag, tagColor] = SEVERITY_TAGS[d.severity] || SEVERITY_TAGS.info

    // a long title gets smaller letters instead of running over the line under it
    const title = piece('title', 'title', 40, 150, 820, 200, { text: d.title, font: 'dot', size: 72, color: 'paper' })
    for (; title.size > 36; title.size -= 4) {
        nuSetFont(ctx, title)
        if (nuWrap(ctx, title.text, title.w - PAD * 2).length <= Math.floor((title.h - PAD * 2) / Math.round(title.size * 1.06))) break
    }

    const body = piece('body', 'text', 40, 384, 820, 776, { font: 'body', size: 28, color: 'paper' })
    nuSetFont(ctx, body)
    const lines = nuWrap(ctx, MiniMd.plain(d.body || ''), body.w - PAD * 2)
    const max = Math.floor((body.h - PAD * 2) / Math.round(body.size * 1.4))
    if (lines.length > max) lines.splice(max - 1, lines.length, '… (sigue en la versión nueva del launcher)')
    body.text = lines.join('\n')

    return {
        blocks: [
            piece('top', 'rule', 40, 44, 820, 6, { color: 'paper' }),
            piece('tag', 'tag', 40, 64, 260, 56, { text: tag, font: 'mono', size: 26, color: tagColor }),
            piece('when', 'text', 320, 72, 540, 48, { text: [nuShortDate(d.date), d.time, d.version].filter(Boolean).join(' · '), font: 'mono', size: 22, color: 'dim' }),
            title,
            piece('line', 'rule', 40, 360, 820, 4, { color: 'dim' }),
            body
        ]
    }
}

const nuFontsReady = () => Promise.all([document.fonts.load('700 72px Doto'), document.fonts.load('400 22px "Geist Mono"')]).catch(() => {})

/** Renders the page into a Blob (WebP when the browser can, PNG otherwise). */
async function nuRenderBlob(draft) {
    await nuFontsReady()
    const canvas = document.createElement('canvas')
    canvas.width = PAGE.w; canvas.height = PAGE.h
    nuDrawPage(canvas.getContext('2d'), nuNovedadEditor(draft), new Map(), true)
    return new Promise((resolve) => canvas.toBlob((blob) => resolve(blob), 'image/webp', 0.88))
}

// ---------------------------------------------------------------- dates

const nuPad = (n) => String(n).padStart(2, '0')
function nuToLocal(iso) {
    if (!iso) return ''
    const d = new Date(iso)
    return `${d.getFullYear()}-${nuPad(d.getMonth() + 1)}-${nuPad(d.getDate())}T${nuPad(d.getHours())}:${nuPad(d.getMinutes())}`
}
const nuFromLocal = (local) => (local ? new Date(local).toISOString() : null)
const nuToday = () => nuToLocal(new Date().toISOString()).slice(0, 10)

/** "Until" from two optional fields, in the time of this PC. Only a date: the start of that day. Only a time: the next time it comes. */
function nuUntil(dateStr, timeStr) {
    if (dateStr) return { until: new Date(`${dateStr}T${timeStr || '00:00'}`).toISOString(), untilHasTime: !!timeStr }
    if (!timeStr) return { until: null, untilHasTime: false }
    const [hours, minutes] = timeStr.split(':').map(Number)
    const next = new Date()
    next.setHours(hours, minutes, 0, 0)
    if (next <= new Date()) next.setDate(next.getDate() + 1)
    return { until: next.toISOString(), untilHasTime: true }
}
/** The other way round, to fill the two fields. */
function nuUntilFields(maintenance) {
    const local = nuToLocal(maintenance.until)
    return { date: local.slice(0, 10), time: maintenance.untilHasTime === false ? '' : local.slice(11) }
}
const nuIsPast = (maintenance) => !!maintenance.until && Date.parse(maintenance.until) <= Date.now()
function nuUntilPhrase(maintenance) {
    if (!maintenance.until) return 'Sin fecha: lo quitas tú a mano.'
    if (nuIsPast(maintenance)) return 'Esa fecha ya pasó: el mantenimiento no tendría efecto.'
    const when = new Date(maintenance.until)
    const day = when.toLocaleDateString('es-MX', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    return `Se quita solo el ${day}${maintenance.untilHasTime === false ? ', al empezar el día' : ` a las ${nuPad(when.getHours())}:${nuPad(when.getMinutes())}`}.`
}

// ---------------------------------------------------------------- loading and saving

async function noticesEnter() {
    if (!nu.data) $('#noticesContent').replaceChildren(h('div', { class: 'skeleton', style: 'height:320px' }))
    await loadNotices()
}

async function loadNotices(keepSelection = true) {
    try {
        nu.data = await api('/api/notices')
        nu.error = null
        if (!nu.access || !nu.accessDirty) { nu.access = { modpacks: structuredClone(nu.data.modpacks), launcher: structuredClone(nu.data.launcher) }; nu.untilFields = {} }
        const known = nu.data.notices.find((n) => n.id === nu.id)
        if (!keepSelection || !known) nuSelectNotice(nu.data.notices[0]?.id || null, false)
        else if (!nu.dirty) nuSelectNotice(nu.id, false)
    } catch (err) {
        nu.data = null
        nu.error = err.message === 'No encontrado' ? 'Este Publisher es anterior a las novedades. Ciérralo y ábrelo de nuevo con su acceso directo.' : err.message
    }
    nuPaint()
}

function nuSelectNotice(id, paint = true) {
    nu.id = id
    const found = nu.data && nu.data.notices.find((n) => n.id === id)
    nu.draft = found ? structuredClone(found) : null
    const d = nu.draft
    if (d) {
        // an old notice (a drawn page) opens in the same form: its summary is the description, its publication day the date
        if (d.kind !== 'novedad') { d.body = d.summary || ''; d.date = nuToLocal(d.firstPublishedAt || d.createdAt).slice(0, 10); d.time = ''; d.version = '' }
        d.target = d.targets.includes('*') ? '*' : d.targets[0]
    }
    nu.dirty = false
    if (paint) nuPaint()
}

async function nuNewNotice() {
    if (nu.dirty && !confirm('Tienes cambios sin guardar en esta novedad. ¿Los descartas?')) return
    try {
        const made = await api('/api/notices', { method: 'POST', body: { kind: 'novedad', title: 'Novedad nueva', severity: 'info', targets: ['*'], date: nuToday(), body: '', published: true } })
        nu.data = await api('/api/notices')
        nuSelectNotice(made.id)
    } catch (err) { toast(err.message, true) }
}

async function nuSave() {
    const d = nu.draft
    if (!d || nu.saving) return
    if (!d.title.trim()) { toast('Ponle un título a la novedad.', true); return }
    if (!d.date) { toast('Ponle una fecha a la novedad.', true); return }
    if (!(d.body || '').trim()) { toast('Escribe la descripción de la novedad.', true); return }
    nu.saving = true; nuPaint()
    try {
        await api(`/api/notices/${encodeURIComponent(d.id)}`, { method: 'POST', body: { kind: 'novedad', title: d.title, severity: d.severity, targets: [d.target], date: d.date, time: d.time, version: d.version, body: d.body, published: d.published === true } })
        const blob = await nuRenderBlob(d)
        await api(`/api/notices/${encodeURIComponent(d.id)}/image`, { method: 'POST', raw: blob })
        nu.dirty = false
        toast('Novedad guardada.')
        await loadNotices()
    } catch (err) { toast(err.message, true) }
    nu.saving = false
    nuPaint()
}

async function nuDelete() {
    if (!nu.draft || !confirm(`¿Borrar la novedad "${nu.draft.title}"? Si ya estaba publicada, deja de verse la próxima vez que publiques.`)) return
    try { await api(`/api/notices/${encodeURIComponent(nu.draft.id)}`, { method: 'DELETE' }); nu.id = null; nu.dirty = false; await loadNotices(false); toast('Novedad borrada.') } catch (err) { toast(err.message, true) }
}

// ---------------------------------------------------------------- painting the tab

function nuPaint() {
    const box = $('#noticesContent')
    if (!box) return
    if (nu.error) { box.replaceChildren(h('div', { class: 'module' }, h('h2', {}, 'Novedades'), h('p', { class: 'muted' }, nu.error))); return }
    if (!nu.data) { box.replaceChildren(h('div', { class: 'skeleton', style: 'height:320px' })); return }

    const segmented = h('div', { class: 'segmented', role: 'tablist' },
        [['avisos', 'Novedades'], ['modpacks', 'Mantenimiento']].map(([id, label]) => h('button', { type: 'button', role: 'tab', 'aria-selected': String(nu.sub === id), class: nu.sub === id ? 'active' : '', onclick: () => { nu.sub = id; nuPaint() } }, label)))
    const body = nu.sub === 'avisos' ? nuNoticesView() : nuMaintenanceView()
    box.replaceChildren(h('div', { class: 'nx' }, h('div', { class: 'nx-top' }, segmented, h('div', { class: 'nx-bar', id: 'nxBar' })), body))
    nuPaintBar()
    if (nu.sub === 'avisos' && nu.draft) nuPreview()
    Life?.refresh()
}

/** The strip at the top right: what is unsaved, what is unpublished, and the button that sends it all. */
function nuPaintBar() {
    const bar = $('#nxBar')
    if (!bar || !nu.data) return
    const pending = nu.data.published.pending || nu.accessDirty
    const at = nu.data.published.at
    const drafts = nu.data.notices.filter((n) => !n.published).length
    bar.replaceChildren(...[
        h('span', { class: 'muted nx-status' }, nu.dirty || nu.accessDirty ? 'Hay cambios sin guardar' : pending ? 'Hay cambios sin publicar' : at ? `Publicado ${ago(at)}` : 'Nada publicado todavía'),
        drafts > 0 && h('span', { class: 'chip warn', title: 'Un borrador no se publica. Ábrelo y marca «Publicarla con Publicar cambios».' }, drafts === 1 ? '1 novedad en borrador' : `${drafts} novedades en borrador`),
        h('button', { class: 'btn small', disabled: nu.saving || !!state.running, title: 'Los jugadores vuelven a ver todo como antes de la última publicación', onclick: nuUndoPublish }, 'Deshacer última publicación'),
        h('button', { class: 'btn paper', disabled: nu.saving || !!state.running, onclick: nuPublish }, withIcon('upload', 'Publicar cambios'))
    ].filter(Boolean))
}

/** The links that would go out, with what each one does: a list for a person to read. */
function nuLinkReport(out) {
    const line = (r) => `• ${r.where}: ${r.ok === true ? 'abre' : r.ok === null ? `no pude confirmarlo (${r.note})` : r.note}`
    return out.results.filter((r) => r.ok !== true).map(line).join('\n')
}

async function nuUndoPublish() {
    if (!confirm('Los jugadores van a volver a ver las novedades, los mantenimientos y la whitelist como estaban ANTES de la última publicación.\n\nTus borradores no se tocan: se quedan aquí, marcados como sin publicar.\n\n¿Deshacer la última publicación?')) return
    runJob('Deshacer la última publicación', '/api/jobs/undo-notices', {}, () => { toast('Deshecho. Los jugadores lo verán en 1-2 minutos.'); loadNotices() })
}

async function nuPublish() {
    // los mantenimientos y la agenda se guardan solos al publicar: una casilla marcada y sin «Guardar ajustes» no llegaba a nadie
    if (nu.accessDirty) {
        await nuSaveAccess()
        if (nu.accessDirty) return // no se pudo guardar (o se canceló): no se publica a medias
    }
    if (nu.dirty && !confirm('La novedad abierta tiene cambios sin guardar y no se van a publicar. ¿Continuar?')) return
    // a button that leads nowhere is found out by the players: look first
    try {
        const links = await api('/api/notices/check-links', { method: 'POST', body: {} })
        if (links.broken && !confirm(`Estos enlaces no abren:\n\n${nuLinkReport({ results: links.results.filter((r) => r.ok === false) })}\n\n¿Publicar de todos modos?`)) return
    } catch { /* the check is a courtesy: without it publishing goes on */ }
    const drafts = nu.data ? nu.data.notices.filter((n) => !n.published).length : 0
    runJob('Publicar novedades', '/api/jobs/publish-notices', {}, () => { toast(!drafts ? 'Novedades publicadas.' : `Novedades publicadas. ${drafts === 1 ? 'Una novedad sigue como borrador y no se ve.' : `${drafts} novedades siguen como borrador y no se ven.`}`); loadNotices() })
}

// ---- view 1: the novedades

const nuPackName = (id) => nu.data.packs.find((p) => p.id === id)?.name || id
function nuField(label, control) { return h('label', {}, label, control) }

function nuNoticesView() {
    const list = nu.data.notices.map((n) => {
        const where = n.targets.includes('*') ? 'Todos' : n.targets.length === 1 ? nuPackName(n.targets[0]) : `${n.targets.length} modpacks`
        const when = new Date(n.date ? `${n.date}T00:00` : n.firstPublishedAt || n.createdAt).toLocaleDateString('es-MX')
        return h('button', { class: `nx-item${n.id === nu.id ? ' on' : ''}`, onclick: () => { if (n.id === nu.id) return; if (nu.dirty && !confirm('Tienes cambios sin guardar en esta novedad. ¿Los descartas?')) return; nuSelectNotice(n.id) } },
            h('span', { class: `nx-dot ${n.severity}`, title: SEVERITY_NAMES[n.severity] }),
            h('span', { class: 'nx-item-text' }, h('b', {}, n.title), h('small', { class: 'muted' }, `${where} · ${when} · ${n.published ? 'Publicada' : 'Borrador'}`)))
    })
    const side = h('section', { class: 'module nx-side' },
        h('div', { class: 'module-head' }, h('h2', {}, 'Novedades'), h('span', { class: 'chip tnum' }, String(nu.data.notices.length)), h('button', { class: 'btn paper small', onclick: nuNewNotice }, withIcon('plus', 'Nueva'))),
        list.length ? h('div', { class: 'nx-list' }, list) : h('p', { class: 'muted' }, 'Todavía no hay novedades. Dale a Nueva para escribir la primera.'))
    if (!nu.draft) return h('div', { class: 'nx-avisos' }, side)
    return h('div', { class: 'nx-avisos' }, side, h('div', { class: 'nx-right' }, nuDataCard(), nuPreviewCard()))
}

function nuDataCard() {
    const d = nu.draft
    const touch = () => { nu.dirty = true; nuPaintBar(); nuPreview() }
    const input = (key, attrs) => h('input', { ...attrs, value: d[key] || '', oninput: (e) => { d[key] = e.target.value; touch() } })
    const targets = [['*', 'Todos los modpacks'], ...nu.data.packs.map((p) => [p.id, p.profileOf ? `${p.name} (perfil)` : p.name])]
    if (!targets.some(([id]) => id === d.target)) targets.push([d.target, d.target])
    return h('section', { class: 'module', id: 'nxData' },
        d.kind !== 'novedad' ? h('p', { class: 'note' }, `Este es un aviso viejo con página dibujada. Si lo guardas, la página se cambia por una de solo texto.${d.targets.length > 1 ? ' Se ve en varios modpacks y ahora solo se puede elegir uno o todos.' : ''}`) : null,
        h('div', { class: 'field' }, h('span', { class: 'label' }, 'Nivel'), h('div', { class: 'segmented' }, Object.entries(SEVERITY_NAMES).map(([value, label]) => h('button', { type: 'button', class: d.severity === value ? 'active' : '', onclick: () => { d.severity = value; nu.dirty = true; nuPaint() } }, label)))),
        nuField('Para quién', h('select', { onchange: (e) => { d.target = e.target.value; touch() } }, targets.map(([id, label]) => h('option', { value: id, selected: d.target === id }, label)))),
        h('div', { class: 'nx-two' }, nuField('Fecha', input('date', { type: 'date' })), nuField('Hora (opcional)', input('time', { type: 'time' }))),
        nuField('Versión (opcional)', input('version', { maxlength: 24, placeholder: 'v1.4' })),
        nuField('Título', input('title', { maxlength: 90 })),
        nuField('Descripción', h('textarea', { rows: 8, maxlength: 4000, value: d.body || '', oninput: (e) => { d.body = e.target.value; touch() } })),
        h('small', { class: 'muted' }, 'Para lista, empieza la línea con - o *. Para lista numerada, con 1. Entre *asteriscos* va en negritas y entre _guiones bajos_ en cursiva.'),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: d.published === true, onchange: (e) => { d.published = e.target.checked; touch() } }), 'Publicarla con «Publicar cambios» (si lo quitas, se queda como borrador y nadie la ve)'),
        h('div', { class: 'nx-actions' }, h('button', { class: 'btn paper', disabled: nu.saving, onclick: nuSave }, withIcon('check', nu.saving ? 'Guardando…' : 'Guardar')), h('button', { class: 'btn danger', onclick: nuDelete }, 'Borrar')))
}

function nuPreviewCard() {
    return h('section', { class: 'module' },
        h('div', { class: 'module-head' }, h('h3', {}, 'Así se ve en Crownbit')),
        h('div', { class: 'nv-preview', id: 'nvText' }),
        h('div', { class: 'module-head', style: 'margin-top:18px' }, h('h3', {}, 'Así se ve en el launcher 3.10.2')),
        h('canvas', { id: 'nvCanvas', width: PAGE.w, height: PAGE.h, style: `width:${PAGE.w * nu.scale}px`, 'aria-label': 'Imagen de la novedad para el launcher viejo' }),
        h('small', { class: 'muted' }, 'El launcher viejo no entiende texto: le mandamos esta imagen con el mismo texto. Se hace sola al guardar.'))
}

function nuPreview() {
    const box = $('#nvText'), canvas = $('#nvCanvas'), d = nu.draft
    if (!box || !canvas || !d) return
    const text = h('div', {})
    text.innerHTML = MiniMd.html(d.body || '')   // MiniMd escapes everything
    box.replaceChildren(h('h4', {}, d.title), h('small', { class: 'muted' }, [nuShortDate(d.date), d.time, d.version].filter(Boolean).join(' · ')), text)
    nuFontsReady().then(() => nuDrawPage(canvas.getContext('2d'), nuNovedadEditor(d), new Map(), true))
}

// ---- view 2: maintenance (all of the launcher, and each modpack with its schedule and news link)

/** The two optional "until" fields and the sentence of what will happen. `key` keeps what was typed while there are unsaved changes. */
function nuUntilControls(key, maintenance, touch) {
    const fields = (nu.untilFields[key] ||= nuUntilFields(maintenance))
    const phrase = h('small', {})
    const say = () => { phrase.textContent = nuUntilPhrase(maintenance); phrase.className = nuIsPast(maintenance) ? 'nx-past' : 'muted' }
    say()
    const input = (name, type) => h('input', { type, value: fields[name], onchange: (e) => { fields[name] = e.target.value; Object.assign(maintenance, nuUntil(fields.date, fields.time)); say(); touch() } })
    return [h('div', { class: 'nx-two' }, nuField('Hasta el día (opcional)', input('date', 'date')), nuField('A las (opcional)', input('time', 'time'))), phrase]
}

/** The accounts that still get in during a maintenance, added by Minecraft name. `key` is the modpack, or '*' for the whole launcher. */
function nuAllowField(key, m, touch, note) {
    const add = async () => {
        try { const found = await api(`/api/notices/uuid?name=${encodeURIComponent(nu.newAllow[key] || '')}`); if (!(m.allow ||= []).some((x) => x.uuid === found.uuid)) m.allow.push(found); nu.newAllow[key] = ''; touch(); nuPaint() } catch (err) { toast(err.message, true) }
    }
    const chip = (a) => h('span', { class: 'chip' }, a.name, h('button', { class: 'chip-x', title: 'Quitar', onclick: () => { m.allow = m.allow.filter((x) => x.uuid !== a.uuid); touch(); nuPaint() } }, '×'))
    const input = h('input', { placeholder: 'Nombre de Minecraft', maxlength: 16, 'aria-label': 'Nombre de Minecraft', value: nu.newAllow[key] || '', oninput: (ev) => { nu.newAllow[key] = ev.target.value }, onkeydown: (ev) => { if (ev.key === 'Enter') add() } })
    return h('div', { class: 'field' }, h('span', { class: 'label' }, 'Jugadores que sí pueden entrar (cuenta de Microsoft; los que juegan sin conexión nunca)'), h('div', { class: 'chips' }, (m.allow || []).map(chip)),
        h('small', { class: 'muted' }, note),
        h('div', { class: 'nx-add' }, input, h('button', { class: 'btn small', onclick: add }, 'Agregar')))
}

function nuMaintenanceView() {
    const packs = nu.data.packs.filter((p) => p.active)
    const entry = (id) => (nu.access.modpacks[id] ||= {})
    const touch = () => { nu.accessDirty = true; nuPaintBar(); const save = $('#nxSaveAccess'); if (save) save.disabled = false }
    const all = (nu.access.launcher.maintenance ||= { active: false, until: null, untilHasTime: false })
    const whole = h('section', { class: 'module nx-all' },
        h('div', { class: 'module-head' }, h('h2', {}, 'Todo el launcher')),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', id: 'nxAll', checked: all.active, onchange: (e) => { all.active = e.target.checked; touch(); nuPaint() } }), 'Mantenimiento de todo el launcher: nadie juega ningún modpack (salvo los de la lista)'),
        all.active ? [...nuUntilControls('*', all, touch), nuAllowField('*', all, touch, 'De estos jugadores se publica el id de su cuenta, no el nombre.')] : null,
        h('small', { class: 'muted' }, 'El launcher 3.10.2 no entiende esto y deja jugar normal; solo lo respeta Crownbit 4.0.0 o posterior. La lista de jugadores necesita la 4.1.1; los anteriores los bloquean igual.'))
    const summaryChips = (e) => [e.maintenance?.active && h('span', { class: 'chip warn' }, 'Mantenimiento'), e.schedule?.from && Date.parse(e.schedule.from) > Date.now() && h('span', { class: 'chip' }, `Desde ${new Date(e.schedule.from).toLocaleDateString('es-MX')}`), e.schedule?.until && h('span', { class: 'chip' }, `Hasta ${new Date(e.schedule.until).toLocaleDateString('es-MX')}`), e.novedades && h('span', { class: 'chip' }, 'Novedades')]
    const card = (p) => {
        const e = entry(p.id)
        const open = nu.openPack === p.id
        const head = h('button', { class: 'nx-pack-head', 'aria-expanded': String(open), onclick: () => { nu.openPack = open ? null : p.id; nuPaint() } }, h('b', {}, p.name), p.profileOf ? h('small', { class: 'muted' }, 'perfil') : null, h('span', { class: 'nx-pack-chips' }, summaryChips(e)))
        if (!open) return h('div', { class: 'module nx-pack' }, head)
        const m = (e.maintenance ||= { active: false, message: '', until: null, untilHasTime: false, allow: [] })
        const s = (e.schedule ||= { from: null, until: null })
        return h('div', { class: 'module nx-pack open' }, head,
            h('div', { class: 'nx-pack-body' },
                h('div', { class: 'nx-block' },
                    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: m.active, onchange: (ev) => { m.active = ev.target.checked; touch(); nuPaint() } }), 'Mantenimiento: nadie juega ni actualiza este modpack'),
                    m.active ? [
                        ...nuUntilControls(p.id, m, touch),
                        nuAllowField(p.id, m, touch, 'De estos jugadores sí se publica el id de su cuenta (lo necesita el launcher 3.10.2).')
                    ] : null),
                h('div', { class: 'nx-block' }, h('span', { class: 'label' }, 'Agenda'), h('div', { class: 'nx-two' },
                    nuField('Disponible desde', h('input', { type: 'datetime-local', value: nuToLocal(s.from), onchange: (ev) => { s.from = nuFromLocal(ev.target.value); touch() } })),
                    nuField('Retirado desde', h('input', { type: 'datetime-local', value: nuToLocal(s.until), onchange: (ev) => { s.until = nuFromLocal(ev.target.value); touch() } }))),
                    h('small', { class: 'muted' }, 'Antes de la fecha sale "próximamente" con su cuenta atrás. Después de la de retirado no se puede jugar y aparece el botón roto.')),
                h('div', { class: 'nx-block' }, nuField('Enlace de novedades de este modpack (https)', h('input', { placeholder: 'https://discord.com/channels/...', value: e.novedades || '', oninput: (ev) => { e.novedades = ev.target.value.trim(); touch() } })))))
    }
    return h('div', { class: 'nx-packs' }, whole,
        h('p', { class: 'muted' }, 'La hora que pongas aquí es la de tu PC. El launcher la compara con la del servidor, así que cambiar el reloj de una PC no adelanta nada.'),
        packs.length ? packs.map(card) : h('p', { class: 'muted' }, 'Todavía no hay modpacks activos.'),
        h('div', { class: 'nx-actions' }, h('button', { class: 'btn paper', id: 'nxSaveAccess', disabled: !nu.accessDirty, onclick: nuSaveAccess }, withIcon('check', 'Guardar ajustes'))))
}

async function nuSaveAccess() {
    // "only a time" means the next time it comes, counted from now and not from when it was typed
    const all = nu.access.launcher.maintenance
    for (const [key, fields] of Object.entries(nu.untilFields)) {
        const target = key === '*' ? all : nu.access.modpacks[key]?.maintenance
        if (target && !fields.date && fields.time) Object.assign(target, nuUntil('', fields.time))
    }
    const past = [all, ...Object.values(nu.access.modpacks).map((e) => e.maintenance)].some((m) => m && m.active && nuIsPast(m))
    if (past && !confirm('Hay un mantenimiento con la fecha «hasta» ya pasada: no va a tener efecto. ¿Guardar de todos modos?')) return
    try {
        const cleaned = {}
        // maintenance saved before "untilHasTime" existed had a time: it keeps it
        const withTime = (m) => ({ ...m, untilHasTime: m.untilHasTime !== false && !!m.until })
        for (const [id, e] of Object.entries(nu.access.modpacks)) cleaned[id] = { maintenance: e.maintenance && e.maintenance.active ? withTime(e.maintenance) : null, schedule: e.schedule && (e.schedule.from || e.schedule.until) ? e.schedule : null, novedades: e.novedades || null }
        const all = nu.access.launcher.maintenance
        await api('/api/notices/access', { method: 'POST', body: { modpacks: cleaned, launcher: { maintenance: all && all.active ? withTime(all) : { active: false } } } })
        nu.accessDirty = false
        toast('Ajustes guardados. Salen a los jugadores con «Publicar cambios».')
        await loadNotices()
    } catch (err) { toast(err.message, true) }
}
