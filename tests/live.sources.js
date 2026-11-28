/* Chạy Code.gs với mạng thật (cần curl) để kiểm tra các nguồn giá: node tests/live.sources.js FPT VNM */
const fs = require('fs'); const vm = require('vm'); const path = require('path'); const { execFileSync } = require('child_process');
const ctx = {
  UrlFetchApp: { fetch: (url, o) => {
    o = o || {}; const args = ['-s', '-L', '-m', '20', '-A', 'Mozilla/5.0', '-w', '\n%{http_code}', url];
    if (o.method === 'post') { Object.entries(o.payload || {}).forEach(([k, v]) => args.push('--data-urlencode', k + '=' + v)); }
    Object.entries(o.headers || {}).forEach(([k, v]) => args.push('-H', k + ': ' + v));
    if (o.contentType) args.push('-H', 'Content-Type: ' + o.contentType);
    if (typeof o.payload === 'string') args.push('--data-binary', o.payload);
    const out = execFileSync('curl', args, { maxBuffer: 20e6 }).toString(); const i = out.lastIndexOf('\n');
    return { getResponseCode: () => Number(out.slice(i + 1)), getContentText: () => out.slice(0, i) };
  } },
  Utilities: { formatDate: (d) => d.toISOString().slice(0, 10).split('-').reverse().join('/') },
  Logger: { log: console.log }, console,
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../apps-script/Code.gs'), 'utf8'), ctx);
console.log(JSON.stringify(ctx.fetchFxGold_(), null, 1));
(process.argv.slice(2).length ? process.argv.slice(2) : ['FPT', 'VNM']).forEach((c) => { try { console.log(c, JSON.stringify(ctx.fetchStock_(c))); } catch (e) { console.log(c, 'lỗi', e.message); } });
