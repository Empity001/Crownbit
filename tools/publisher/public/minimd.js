/* Minimal markdown of the "novedades". One file for the page (window.MiniMd) and for Node (lib/notices.js, the summary).
   Crownbit 4.0.0 repeats exactly these rules: "-"/"*" bullets, "1." numbered, *bold*, _italic_, blank line = new paragraph. No nesting. */
const MiniMd = (() => {
    const BOLD = /(^|[^A-Za-z0-9*])\*([^*\n]+?)\*(?![A-Za-z0-9])/g
    const ITALIC = /(^|[^A-Za-z0-9_])_([^_\n]+?)_(?![A-Za-z0-9])/g

    /** Cuts each span where the marker matches, and marks the inside with `key`. */
    function mark(spans, regex, key) {
        const out = []
        for (const span of spans) {
            let from = 0
            for (const m of span.t.matchAll(regex)) {
                const start = m.index + m[1].length
                if (start > from) out.push({ ...span, t: span.t.slice(from, start) })
                out.push({ ...span, t: m[2], [key]: true })
                from = m.index + m[0].length
            }
            if (from < span.t.length) out.push({ ...span, t: span.t.slice(from) })
        }
        return out
    }
    const inline = (line) => mark(mark([{ t: line }], BOLD, 'b'), ITALIC, 'i')

    function parse(text) {
        const blocks = []
        let open = null   // the block the next line may join
        const join = (type) => {
            if (!open || open.type !== type) { open = type === 'p' ? { type, lines: [] } : { type, items: [] }; blocks.push(open) }
            return open
        }
        for (const line of String(text ?? '').replace(/\r\n?/g, '\n').split('\n')) {
            if (line.trim() === '') { open = null; continue }
            const bullet = line.match(/^\s*[-*]\s+(.+)$/)
            const numbered = !bullet && line.match(/^\s*(\d{1,3})\.\s+(.+)$/)
            if (bullet) join('ul').items.push(inline(bullet[1]))
            else if (numbered) join('ol').items.push({ n: Number(numbered[1]), spans: inline(numbered[2]) })
            else join('p').lines.push(inline(line))
        }
        return blocks
    }

    const bare = (spans) => spans.map((s) => s.t).join('')
    const plain = (text) => parse(text).map((block) => block.type === 'p' ? block.lines.map(bare).join('\n')
        : block.type === 'ul' ? block.items.map((item) => `• ${bare(item)}`).join('\n')
        : block.items.map((item) => `${item.n}. ${bare(item.spans)}`).join('\n')).join('\n')

    const escape = (value) => value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c])
    const rich = (spans) => spans.map((s) => {
        let out = escape(s.t)
        if (s.i) out = `<i>${out}</i>`
        if (s.b) out = `<b>${out}</b>`
        return out
    }).join('')
    const html = (text) => parse(text).map((block) => block.type === 'p' ? `<p>${block.lines.map(rich).join('<br>')}</p>`
        : block.type === 'ul' ? `<ul>${block.items.map((item) => `<li>${rich(item)}</li>`).join('')}</ul>`
        : `<ol>${block.items.map((item) => `<li value="${item.n}">${rich(item.spans)}</li>`).join('')}</ol>`).join('')

    return { parse, plain, html }
})()
if (typeof module !== 'undefined') module.exports = MiniMd
