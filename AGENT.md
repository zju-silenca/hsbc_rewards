# AGENT.md：修改与发版指南

本仓库包含两部分：
- 一个油猴脚本：在汇丰香港网银页面抓取信用卡交易，计算奖赏，并导出全公式 Excel。
- 一个纯前端的返利看板网站，托管在 GitHub Pages 上，绑定自定义域名：正式站 `https://hfhk.rewards.kdns.fr/`，开发测试站在其下的 `dev/`。`zju-silenca.github.io/hsbc_rewards/` 会自动跳转到自定义域名。

修改代码或发版前请读完本文。

## 目录结构

```
hsbc_bill_export.user.js     油猴脚本 = 计算核心（唯一的一份算法）
web/
  public/                    网站源文件（只放手写文件）
    index.html app.js        返利看板
    offers.html              优惠信息（施工中）
    app.css                  全站样式（含深色模式）
    theme.js                 非看板页的深浅色切换
    nav.js                   页面导航（手机在底部、电脑在顶部，下滑隐藏）
  scripts/build.mjs          构建 dist/（部署到 GitHub Pages 的目录）
  scripts/serve.mjs          本地预览用的静态服务器
.github/workflows/deploy.yml 发布 Release / push dev 后部署到 GitHub Pages
```

`web/dist/` 由 `npm run build` 生成，已加入 `.gitignore`，不要手改，也不要提交。构建会做这些事：
- 把 `public/` 下所有 CSS/JS、计算核心（根目录脚本）和 ExcelJS 改名为 `assets/<名>.<内容哈希>.<扩展名>`，并替换 HTML 里的引用。HTML 里新增本地 CSS/JS 时直接写源文件名即可；漏掉没打包的引用，构建会报错。
- 复制 HTML，替换其中的占位符：`%SCRIPT_VERSION%`、`%SITE_ENV%`（prod / dev）、`%INSTALL_URL%`（安装脚本按钮的地址）、`%ROBOTS%`。
- 生成 `hsbc_bill_export.user.js`（供用户安装、更新的脚本，地址固定，不加哈希）和 `version.json`（线上版本号，CI 用它核对部署结果）。

## 必须遵守的约束

### 隐私
- **不要提交任何账单数据**：`.har`、`.xlsx`、`.csv` 及任何含交易记录、卡号、姓名的文件。`.gitignore` 已经排除了这些格式，新增导出格式时同步补上。
- **代码里不要硬编码个人信息**：卡号、发卡日、登记日、姓名、账号 ID 等都不行。个人设置一律走「参数」，看板存在本机 localStorage，脚本存在油猴存储。脚本要保持通用。
- **网站禁止任何网络请求**。GitHub Pages 不能设置响应头，CSP 写在每个 HTML 的 `<meta http-equiv="Content-Security-Policy">` 里（`connect-src 'none'`），账单只在浏览器本地处理。新增 HTML 页面时要带上同样的 meta。
  - 不要引入第三方脚本、CDN、统计或字体服务。
  - 第三方库通过 npm 安装，在 `build.mjs` 的 `assets` 里登记，打包进 `assets/`。
  - 页面里不要写内联脚本或内联样式，CSP 不允许。
- **脚本保存时只保留必要字段**：`slimTx` 会去掉完整卡号（只留后四位）和持卡人姓名。新增要保存的字段时，先确认它不含敏感信息。

### 计算核心只有一份
- 规则、渠道识别、退款匹配、Excel 生成都在 `hsbc_bill_export.user.js` 里，看板通过 `window.HSBCBillCore` 复用。不要在 `app.js` 里另写一套算法。
- 脚本被当作普通 `<script data-bill-core>` 加载时，只导出 `Core`，不运行油猴逻辑。
  - 判断依据是 `data-bill-core` 属性，**不要改用 `document.currentScript`**：油猴注入脚本时这个值同样存在，会误判。
- Node 里可以直接 `require('./hsbc_bill_export.user.js')` 拿到 `Core` 做测试。

### 按卡号计算
- 交易按卡号后四位（`Core.cardOf` / `Core.splitByCard`）分组。卡号相同就共用额度，附属卡也算在内。
- 每张卡单独 `normalize` 和计算。「全部」视图是把各卡的结果相加，**不能把所有交易混在一起只算一遍**。
- 看板的参数、实际到账按卡号分别保存在 `br:params-card`、`br:actual-card`。

### Excel
- 汇总全部用公式。单元格写成 `{ formula, result }`，同时带上 JS 算出的缓存值，打开文件不重算也能看到正确数字。
- `交易明细` 等表的列字母是固定的，代码在 `buildWorkbook` 里有断言（报错信息是「列错位」）。增删列时要同步改公式引用和断言。
- 参数表通过 `'参数'!$C$n` 绝对引用；增删参数要检查所有引用它的公式。
- 改了公式要验证：用 LibreOffice 无界面重算导出的文件，再和 JS 缓存值逐格对比，除 `TODAY()` 相关的单元格外应该完全一致。命令示例：

  ```sh
  soffice --headless --convert-to xlsx --outdir out/ in.xlsx
  ```

  对比可以用 openpyxl，分别以 `data_only=True` 读取重算前后的两个文件。

### 脚本与看板之间的通信
- 账单**不经过网址**传递：脚本同时运行在网银和看板两个站点上，数据存在油猴存储（`GM_*`）里，看板页通过同源 `postMessage` 取数据。
- 消息类型：
  - `br-request`：看板向脚本要数据。
  - `br-data`：脚本把数据交给看板。同时带上 `bridge: 1` 和脚本自己的 `version`（取自 `GM_info`）。看板拿它和构建时写进 `<meta name="script-version">` 的本站脚本版本比较，较旧（或是不带 `bridge` 的 4.2.8 及以前的脚本）时显示「更新脚本」按钮；拿不到版本号时不提示。
  - `br-clear`：看板让脚本清空已保存的账单。
- 脚本在看板页就绪后会主动推送一次 `br-data`，看板也会持续请求约 30 秒。这是因为有的管理器（如 iOS 上的 Stay）以页面模式注入，就绪可能要好几秒，不能假设脚本先于页面就绪。
- **网站和脚本是分开发版的，用户装的脚本可能比网站旧，也可能更新**。改消息格式或存储结构（`bill-store-v1` / `bill-settings-v1`）时必须兼容旧版本。确实不兼容时，换一个新键名，并写迁移逻辑。
- 存储里的 `cards` 字段（4.4.0 起，可选）：`{ 后四位: { product, currency, cat, stmtDay, rc, rcAt } }`。
  - 来自网银首页的账户列表（`/accounts/domestic`）和账户详情（`/accounts/credit-cards/<类别>-<加密账号>`）。加密账号只在内存里用来对应卡号，不保存。
  - `rc` 是账户详情里的奖赏钱余额 `hsbcRewardPoints.amount`（整数）。
  - 旧脚本没有这个字段，看板要能在没有它时正常工作（账单日退回 `statementDay`，不关联卡）。
- 双币卡：港币、人民币账户是两个卡号，按 `CARD_GROUPS`（productCode 前 3 位，不受网页语言影响）配对。RC 各算各的账户；②③的签账额度、④的每月门槛和上限、⑤的门槛和 QR 次数两个账户共用（港币按 1:1 计），迎新奖赏只计在人民币账户上。
- 拉取默认是增量的：停止点是 `store.synced[卡号]`（上次**完整**拉取到的最新入账日），不能用已保存的最新一笔——网页自己加载的第一页也会自动保存，拿它当停止点会漏掉后面的页。接上停止点后再往前多看 7 天交易日才停（分页按交易日排序，晚入账的交易会排在后面）。没有停止点的卡拉完所有页；中途失败时保存已拉到的部分，但不更新停止点。
- `mergeStore` 对新数据最早那一天只去掉旧的处理中交易，保留旧的已入账交易；它假设新数据从最新一笔起是连续的，所以网银搜索 / 筛选的结果（`isFilteredTx`）不能存进去。
- 看板把油猴数据和导入的文件用 `mergeBills` 合并显示（已入账的取并集），导入的只存 sessionStorage，不写回油猴。
- 看板地址（`https://hfhk.rewards.kdns.fr/`）出现在脚本的这些地方，改地址时一起改：
  - `@match`（正式站和 `dev/` 都匹配）
  - `@downloadURL`、`@updateURL`：油猴从这里检查和下载更新
  - `CONFIG.VIEWER_URL`：脚本按网址前缀判断是否在看板页

  另外 `scripts/build.mjs` 里的 `PROD_BASE` 要同步。
- 正式站和开发测试站同源（都是 `hfhk.rewards.kdns.fr`），本机存储是共用的。`app.js` 在开发测试站给 localStorage / sessionStorage 的键加了 `dev:` 前缀，新增存储时要走 `LS` / `SS`，不要直接用 `localStorage`。
- 「安装 / 更新脚本」按钮在正式站指向 `github.com/<仓库>/raw/script-vX.Y.Z/hsbc_bill_export.user.js`（构建时由 `SCRIPT_REF` 决定）。这个地址在暴力猴的白名单里，点击后直接弹出安装页，关闭后不会再弹一次；`github.io` 和自定义域名都不在白名单里。开发测试站指向 `raw/dev-script/…`：测试版是构建时生成的，由 CI 强制推送到只有一个提交的 `dev-script` 分支，不要手动改这个分支。按钮旁边保留了本站副本作为备用地址（GitHub 打不开时用）。

### 缓存
- GitHub Pages 对所有文件统一缓存 10 分钟，不能单独设置。发版后 HTML、`.user.js`、`version.json` 最多晚 10 分钟更新。
- CSS/JS 必须经过构建、带上哈希才能被引用：文件名随内容变化，新 HTML 一定拿到新文件。

### 本地存储
- localStorage 只放便利性设置，比如参数、手动修改、主题。每次读写都要包在 try/catch 里，读不到时页面也要能正常显示。
- 改存储格式时写迁移逻辑，参考 `app.js` 的 `migrate()`：旧的 `br:params` / `br:actual` 会迁移成按卡号分组的结构。

## 本地开发

```sh
cd web
npm install
npm run dev        # build + 本地静态服务器，访问 http://localhost:8787（改了源文件要重新运行）
```

- **看板**：拖入 `.har` 或交易 JSON 即可看到数据，不需要油猴。
- **看板和脚本联调**：在浏览器里安装 `http://localhost:8787/hsbc_bill_export.user.js`，并临时给脚本加上 `@match http://localhost:8787/*`。`CONFIG.VIEWER_LOCAL` 里已经包含 localhost。
- **开发测试站**：`https://hfhk.rewards.kdns.fr/dev/`。`dev` 分支比 `main` 新，放还没发布的改动。push 到 `dev` 后 CI 重新部署整个 Pages 站点：正式站部分仍取最新的标签，不受影响；`dev/` 取这次提交。合入 `main` 不会触发部署。
  - 在这里安装的是测试版脚本：`@name`、`@namespace` 和正式版相同，两者互相覆盖安装、共用油猴存储，不会同时运行。它只从 `dev/` 更新，版本号后面带构建时间，每次部署后都能检查到更新。
  - 测试版会读写真实的账单数据：改存储格式时要保证正式版还能读。从正式版换到测试版后第一次运行会备份账单和参数（`bill-backup-v1`），面板上的「恢复备份」可以还原；清空账单时备份一起删除。
  - 脚本用 `CONFIG.CHANNEL`（`prod` / `dev`）区分版本，并随 `br-data` 的 `channel` 告诉看板。看板据此提示「当前是测试版」或「安装测试版」；面板标题也会带「（测试版）」。
  - 开发测试站带 `<meta name="robots" content="noindex">`。线上 `dev/version.json` 里的 `commit` 是部署的提交。
  - 这些都在 `scripts/build.mjs` 里用 `DEPLOY_ENV=dev` 生成，源码里不需要改动。
- **改完界面后自查**：
  - 浅色和深色都看一遍。
  - 手机宽度（390px）下没有横向滚动。
  - 控制台没有 CSP 报错或其他错误。

## 发版

网站和油猴脚本**分开管理版本**，各自打 Release 标签：

| 发布内容 | 先改版本号 | Release 标签 |
|---|---|---|
| 网站（`web/` 下的全部内容，包括看板使用的计算核心） | `web/package.json` 的 `version`，然后运行 `npm install --package-lock-only` 同步 lock 文件 | `web-vX.Y.Z` |
| 油猴脚本（供安装和更新的 `.user.js`） | 脚本头部的 `// @version` | `script-vX.Y.Z` |

### 步骤
1. 改代码，并按上面的约束自测。
2. 改对应的版本号，遵循语义化版本：修复改 Z，新功能改 Y，不兼容改动改 X。
3. 改动先进 `dev` 分支，在开发测试站上验证。没问题后开 PR 合入 `main`。`main` 禁止直接推送，只接受 PR，合并方式只能是 squash。
4. 发布 Release，例如：

   ```sh
   gh release create web-v1.2.0 --title "网站 1.2.0" --notes "- 变更说明"
   gh release create script-v4.3.0 --title "油猴脚本 4.3.0" --notes "- 变更说明"
   ```

5. 在 Actions 页面查看 **Deploy to GitHub Pages** 的运行结果。它会依次：
   1. 正式站取最新的 `web-v*` 标签构建网站，取最新的 `script-v*` 标签作为供下载的脚本。本次发布的是哪一边，就用本次的标签。
   2. 核对标签与文件里的版本号，不一致时直接失败。
   3. 用 `dev` 分支最新提交构建开发测试站，放在 `dev/` 下，和正式站一起部署（Pages 每次部署整个站点）。
   4. 读取线上的 `version.json` 和 `dev/version.json`，确认版本都已更新。

### 注意
- **计算规则改了，两边通常都要发版**：看板的计算核心跟着网站版本走，只发脚本版本的话，看板还在用旧算法。
- **油猴只在 `@version` 变大时提示更新**。改了脚本就一定要调大版本号。
- **Pages 设置**：仓库 Settings → Pages 的来源是 GitHub Actions，Custom domain 是 `hfhk.rewards.kdns.fr`（DNS 在 kdns.fr 的提供商处：`hfhk.rewards.kdns.fr CNAME zju-silenca.github.io`）。用 Actions 部署时不需要 `CNAME` 文件。`github-pages` 环境的部署规则允许 `dev`、`main` 分支和 `web-v*`、`script-v*` 标签（Release 事件在标签上运行），新增触发分支或标签格式时要同步。
- **手动重新部署**：在 Actions 页面点 Run workflow，两边都会取各自最新的标签。
