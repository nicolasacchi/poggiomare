// The pairing code the server prints and the person types into the page.
/** «7341-ABCD-EFGH-JKLM-NPQR», with an address before it when the server is on another computer: «192.168.1.5:7341-…». */
export function parseCode(text) {
  const m = /^(?:(?:wss?:\/\/)?(\[[0-9a-f:.]+\]|[a-z0-9.-]+):)?(\d{2,5})[-\s]+([a-z0-9][a-z0-9\s-]{14,40})$/i.exec(String(text || '').trim()); if (!m) return null; const code = m[3].replace(/[\s-]/g, '').toUpperCase();
  return +m[2] > 0 && +m[2] < 65536 && code.length === 16 ? { host: (m[1] || '127.0.0.1').toLowerCase(), port: +m[2], code } : null;
}
