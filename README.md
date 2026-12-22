# HSBC 信用卡账单导出 + 返利看板

汇丰香港信用卡（Pulse 银联双币钻石卡等）账单工具：
- 在网银上一键拉取交易记录；
- 估算各类奖赏钱（RC）返利；
- 导出全公式 Excel。

## 功能

- **一键拉取账单**：油猴脚本在汇丰网银页面翻页拉取交易（之后只增量拉取新账单），按卡号累计保存在本机的油猴存储里。
- **返利看板**：<https://zju-silenca.github.io/hsbc_rewards/>
  - 按卡号分别展示消费和返利。
  - Pulse 双币卡的港币、人民币账户自动关联：RC 分账户计算，签账额度（特别奖赏、赏世界、内地餐饮门槛、迎新）两个账户合并计算，港币按 1:1。
  - 返利按类型估算：基础奖赏、Pulse 特别奖赏、赏世界、内地餐饮、迎新礼。
  - 还有额度进度、每日消费、消费类型，以及和实际到账 RC 的对账（显示网银里读取到的账户奖赏钱余额）。
- **导出 Excel**：每张卡一个文件，汇总全部用公式。修改参数表或单笔交易的「计返利」，整张表会自动重算。

## 隐私

- 账单只在你自己的浏览器里处理，不经过网址传递，也不上传任何服务器。
- 看板网站通过 CSP 禁止了一切网络请求。
- 导出的 Excel / HAR 文件含卡号尾号和交易明细，请妥善保管。

## 使用

> **看板已迁移到 GitHub Pages**：地址改为 <https://zju-silenca.github.io/hsbc_rewards/>。4.3.0 及更早的脚本还指向旧域名，收不到自动更新，请按下面第 2 步重新安装一次（会覆盖旧脚本，设置和已保存的账单保留）。

1. **安装扩展**
   - 电脑：在浏览器里安装「暴力猴」（Violentmonkey）或 Tampermonkey。打不开 Chrome 扩展商店时，可以改用 Microsoft Edge。
   - 手机：在应用商店安装 Microsoft Edge，再装扩展「暴力猴」；苹果手机用 Stay。
2. **安装脚本**：打开 <https://github.com/zju-silenca/hsbc_rewards/raw/main/hsbc_bill_export.user.js>，按扩展的提示安装。打不开 GitHub 时用看板上的备用地址 <https://zju-silenca.github.io/hsbc_rewards/hsbc_bill_export.user.js>。
3. **拉取账单**：登录 [汇丰网银](https://www.hsbc.com.hk/zh-cn/online/dashboard/)，点击信用卡展开详情账单，再点右下角面板的「拉取更新」。第一次会拉取全部账单，之后只拉新账单；想从头重新拉取时点「全量拉取」。
4. **查看返利**：点面板的「在线查看」打开看板，或点「导出 Excel」。
   - 看板检测不到脚本时（部分手机浏览器），可以在面板点「导出 HAR」，再在看板点「导入文件」。

## 说明

- 本项目与汇丰银行无关。返利按公开条款估算，实际以银行入账为准。
- 欢迎提 issue 反馈问题或补充优惠规则。参与开发请先阅读 [AGENT.md](AGENT.md)。

## 友情链接

- [LINUX DO](https://linux.do/)

## License

[MIT](LICENSE)
