// 构建 dist/（部署到 GitHub Pages 的静态文件）：
//  - public/ 下的手写文件 + 派生文件（计算核心、ExcelJS、可安装的油猴脚本、version.json）
//  - CSS/JS 改名为带内容哈希的 assets/<名>.<哈希>.<扩展名>，HTML 里的引用同步替换；
//    文件名变了浏览器就会取新文件（GitHub Pages 统一缓存 10 分钟，HTML 最多晚 10 分钟更新）
//  - 环境变量 SCRIPT_SRC 可指定供下载的油猴脚本（CI 用它取最新的 script-v* 标签）
//  - DEPLOY_ENV=dev 构建开发测试站：供下载的脚本改成测试版（见 devScript）
//  - SCRIPT_REF：供下载的脚本所在的 git 标签（script-v*）。正式站的「安装脚本」按钮指向 GitHub 上这个标签的文件：
//    github.com/…/raw/… 在暴力猴的白名单里，点击后直接弹出安装页，关掉也不会再弹一次（github.io 不在白名单）
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pub = (p) => resolve(root, 'public', p);
const out = (p) => resolve(root, 'dist', p);
const scriptVersion = (file) => (readFileSync(file, 'utf8').match(/^\/\/ @version\s+(\S+)/m) || [])[1] || null;

// 看板地址（GitHub Pages 自定义域名，zju-silenca.github.io/hsbc_rewards/ 会自动跳转过来）：开发测试站在其下的 dev/
const REPO = 'zju-silenca/hsbc_rewards';
const PROD_BASE = 'https://hfhk.rewards.kdns.fr/';
const DEV_BASE = `${PROD_BASE}dev/`;
const isDev = process.env.DEPLOY_ENV === 'dev';
const commit = (process.env.GITHUB_SHA || '').slice(0, 7) || null;

// 开发测试站提供的脚本（测试版）：名字和命名空间与正式版相同，安装时互相覆盖、共用存储，不会两个同时运行；
// 只从 dev/ 更新，版本号加上构建时间，每次部署 dev 后油猴都能检测到更新
function devScript(src) {
  const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
  const rep = (s, re, to) => {
    if (!re.test(s)) throw new Error(`脚本里没有找到 ${re}，无法生成测试版脚本`);
    return s.replace(re, to);
  };
  let s = src;
  for (const k of ['downloadURL', 'updateURL']) s = rep(s, new RegExp(`^(// @${k}\\s+)${PROD_BASE}(\\S+)$`, 'm'), `$1${DEV_BASE}$2`);
  s = rep(s, /^(\/\/ @description\s+)/m, '$1【测试版】');
  s = rep(s, /^(\/\/ @version\s+\S+)$/m, `$1.${stamp}`);
  return rep(s, /CHANNEL: 'prod'/, "CHANNEL: 'dev'");
}

const coreSrc = resolve(root, '../hsbc_bill_export.user.js');
const distSrc = process.env.SCRIPT_SRC ? resolve(process.env.SCRIPT_SRC) : coreSrc;

rmSync(out(''), { recursive: true, force: true });
mkdirSync(out('assets'), { recursive: true });

// 1. 需要哈希的静态资源：HTML 中的引用路径 → 源文件
const assets = {
  'core.js': coreSrc, // 看板用的计算核心，跟随网站版本
  'vendor/exceljs.min.js': resolve(root, 'node_modules/exceljs/dist/exceljs.min.js'),
};
for (const f of readdirSync(pub(''))) if (/\.(css|js)$/.test(f)) assets[f] = pub(f);

const map = {};
for (const [ref, src] of Object.entries(assets)) {
  const buf = readFileSync(src);
  const hash = createHash('sha256').update(buf).digest('hex').slice(0, 10);
  const ext = extname(ref);
  const name = `assets/${basename(ref, ext)}.${hash}${ext}`;
  writeFileSync(out(name), buf);
  map[ref] = name;
}

// 供下载的油猴脚本（dev 站换成测试版），版本号写进 HTML 供看板判断已安装的脚本是否过旧
const servedScript = isDev ? devScript(readFileSync(distSrc, 'utf8')) : readFileSync(distSrc, 'utf8');
const servedVersion = (servedScript.match(/^\/\/ @version\s+(\S+)/m) || [])[1];
if (!servedVersion) throw new Error('供下载的脚本里没有 @version');

// 「安装脚本」按钮：正式站用 GitHub 上该标签的文件，开发测试站用 CI 推到 dev-script 分支的文件（暴力猴白名单）；
// 没有指定 SCRIPT_REF（本地构建）时用本站的副本
const scriptRef = process.env.SCRIPT_REF || '';
const installUrl = (isDev ? scriptRef === 'dev-script' : /^script-v[\d.]+$/.test(scriptRef))
  ? `https://github.com/${REPO}/raw/${scriptRef}/hsbc_bill_export.user.js`
  : 'hsbc_bill_export.user.js';

// 2. HTML：替换引用，并检查没有遗漏的本地 CSS/JS 引用
for (const f of readdirSync(pub(''))) {
  if (!f.endsWith('.html')) continue;
  const html = readFileSync(pub(f), 'utf8')
    .split('%SCRIPT_VERSION%').join(servedVersion)
    .split('%SITE_ENV%').join(isDev ? 'dev' : 'prod')
    .split('%INSTALL_URL%').join(installUrl)
    // 「换回正式版」：dev 站不知道正式版标签，用 main 分支的文件
    .split('%PROD_INSTALL_URL%').join(isDev ? `https://github.com/${REPO}/raw/main/hsbc_bill_export.user.js` : installUrl)
    .split('%PROD_BASE%').join(PROD_BASE)
    .split('%ROBOTS%').join(isDev ? 'noindex, nofollow' : 'index, follow')
    // 安装按钮本身就指向本站副本时，不需要「备用地址」
    .replace(/<!--alt-->([\s\S]*?)<!--\/alt-->/g, (m, x) => (installUrl.includes('://') ? x : ''))
    .replace(/(\s(?:src|href)=")([^"]+)(")/g, (m, a, ref, b) => (map[ref] ? a + map[ref] + b : m));
  const left = [...html.matchAll(/\s(?:src|href)="([^":]+\.(?:css|js))"/g)].map((x) => x[1]).filter((r) => !r.startsWith('assets/') && !r.endsWith('.user.js'));
  if (left.length) throw new Error(`${f} 引用了未打包的文件：${left.join(', ')}`);
  writeFileSync(out(f), html);
}

// 3. 其他文件
// GitHub Pages 不能设置响应头：CSP、referrer、robots 写在 HTML 的 <meta> 里
writeFileSync(out('.nojekyll'), '');
// 以 .user.js 结尾提供，油猴会识别并弹出安装/更新页（固定地址，不能加哈希）
writeFileSync(out('hsbc_bill_export.user.js'), servedScript);

const version = {
  web: JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8')).version,
  core: scriptVersion(coreSrc),
  script: scriptVersion(out('hsbc_bill_export.user.js')),
  ...(isDev ? { env: 'dev' } : {}),
  ...(isDev && commit ? { commit } : {}), // dev 站直接部署 main 的提交
};
writeFileSync(out('version.json'), JSON.stringify(version, null, 2) + '\n');
console.log('built dist/:', version, `${Object.keys(map).length} 个哈希资源`);
