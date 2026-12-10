/**
 * Abre uma janela de impressão com apenas o conteúdo do elemento indicado.
 * Copia as fontes e o CSS do documento atual para garantir a aparência correta.
 */
export function printElement(el: HTMLElement | null, title = 'Domus') {
  if (!el) return

  const html = el.innerHTML

  // Coleta todos os <style> e <link rel="stylesheet"> do documento pai
  const styles = Array.from(document.querySelectorAll<HTMLElement>('style, link[rel="stylesheet"]'))
    .map(node => node.outerHTML)
    .join('\n')

  const win = window.open('', '_blank', 'width=900,height=700')
  if (!win) return

  win.document.write(`<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <title>${title}</title>
  ${styles}
  <style>
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    }
    body { background: white; color: black; font-family: Inter, sans-serif; padding: 24px; }
    button, .no-print, [data-no-print] { display: none !important; }
  </style>
</head>
<body>${html}</body>
</html>`)

  win.document.close()
  win.focus()
  win.onload = () => { win.print(); win.close() }
  setTimeout(() => { try { win.print(); win.close() } catch { /* janela já fechada */ } }, 800)
}
