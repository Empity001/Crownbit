// The minimal markdown (public/minimd.js) that Crownbit 4.0.0 repeats.
const test = require('node:test')
const assert = require('node:assert')
const MiniMd = require('../public/minimd.js')

test('bullets, numbered lists with their number, and paragraphs', () => {
    assert.strictEqual(MiniMd.html('- a\n* b\n\n3. c\n4. d\n\ne\nf\n\ng'), '<ul><li>a</li><li>b</li></ul><ol><li value="3">c</li><li value="4">d</li></ol><p>e<br>f</p><p>g</p>')
})

test('bold and italics, without breaking player or file names', () => {
    assert.strictEqual(MiniMd.html('*fuerte* y _suave_'), '<p><b>fuerte</b> y <i>suave</i></p>')
    for (const literal of ['Empi_Ty y mi_mod_nuevo', '2*3*4', 'un *sin cerrar', 'otro _sin cerrar']) assert.strictEqual(MiniMd.html(literal), `<p>${literal}</p>`)
})

test('plain text for the summary and the old page, and escaped html', () => {
    assert.strictEqual(MiniMd.plain("Nuevos mods:\n- *Create*\n- Farmer's Delight\n\n_Reinicien el juego_ después de actualizar."), "Nuevos mods:\n• Create\n• Farmer's Delight\nReinicien el juego después de actualizar.")
    assert.strictEqual(MiniMd.html('<script>"x"</script>'), '<p>&lt;script&gt;&quot;x&quot;&lt;/script&gt;</p>')
})
