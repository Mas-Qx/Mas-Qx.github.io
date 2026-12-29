// Rendering only. Keep the author's Markdown and the CMS revision intact.
export function isNetworkNote(text) {
  return text.includes('## Part 1：计算机网络体系结构') && text.includes('#### UDP数据包结构')
}

export function formatNetworkNote(source) {
  if (!isNetworkNote(source)) return source
  let text = source.replace(/\r\n/g, '\n')
    .replace(/^> [A-D]类：\d+~\d+，.*$/gm, line => line.replace(/(\d)~(?=\d)/g, '$1\\~'))
    .replace('一个**归属地址（Home Address）**固定', '一个 **归属地址（Home Address）** 固定')

  // Keep the bit ruler and the packet in the same scrolling region. Remove
  // the old individual cell margins; the layout uses real bit-width columns.
  let tcp
  text = text.replace(/<div style="max-width: (600|700)px; margin: 1\.5rem auto;">\s*<div style="display: flex;[^"]*">([\s\S]*?)<\/div>\s*(<table [^>]*>[\s\S]*?<\/table>)\s*<\/div>/g,
    (original, width, ruler, table) => {
      if (!table.includes('源端口') || !table.includes('目的端口')) return original
      const kind = width === '600' ? 'udp' : 'tcp'
      const clean = item => item.replace(/ style="[^"]*"/g, '')
      const columns = kind === 'tcp' ? '<colgroup><col><col><col><col span="4"></colgroup>' : ''
      const result = '<div class="net-packet net-' + kind + '"><div class="net-ruler">' +
        clean(ruler) + '</div>' + clean(table).replace('<table>', '<table>' + columns) + '</div>'
      if (kind === 'tcp') tcp = result
      return result
    })

  // Put the existing diagram alongside the text diagram of the same header.
  // Don't replace the author's fallback, or move unrelated figures.
  const plain = /#### TCP报文段结构\n\n(\x60{3}\n 0 +15 16 +31\n┌[^]*?┘\n\x60{3})/
  if (tcp && text.includes('#### TCP三次握手（连接建立）\n\n' + tcp) && plain.test(text)) {
    text = text.replace('\n\n' + tcp, '').replace(plain, (_, block) =>
      '#### TCP报文段结构\n\n' + tcp + '\n\n<details><summary>查看纯文本报头</summary>\n\n' + block + '\n\n</details>')
  }

  // Hundreds of padding spaces put the receiving side off screen on phones.
  return text.replace(/^\x60{3}\n(发送方 ─+→ SMTP ─+→ 发送方邮件服务器 ─+→ SMTP ─+→ 接收方邮件服务器)\n +↓\n +POP3\/IMAP\n +↓\n +接收方\n\x60{3}$/m,
    (_, route) => '<div class="net-mail">' +
      [...route.split(/ ─+→ /), 'POP3/IMAP', '接收方'].map(item => '<span>' + item + '</span>').join('') + '</div>')
}
