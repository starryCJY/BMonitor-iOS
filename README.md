# 币监控 · BMonitor iOS

使用 React Native、Expo SDK 58 和 TypeScript 开发的 iPhone 行情监控应用。正式版由手机直连所选行情源，无需启动桌面程序，不提供交易功能。

## Windows 实时预览

建议安装 Node.js 24 LTS。首次启动会安装锁定的依赖并准备图表资源。开发预览和正式应用各有独立的本地数据。

| 用途 | 在项目目录双击 | 操作 |
| --- | --- | --- |
| iPhone 实时预览 | Start-Expo.cmd | 电脑与手机连接同一可互访的局域网，电脑和 Expo Go 登录同一个 Expo 账号。用 iPhone 相机扫描终端二维码，允许本地网络访问。 |
| 电脑预览 | Start-Web.cmd | 用浏览器打开终端显示的本机地址，可用开发者工具调到 390 × 844 查看窄屏。 |

编辑 App.tsx 或 src 内的页面并保存，Expo 会刷新预览。开发服务器窗口需要保持开启，结束时按 Ctrl+C。更改原生依赖、图标、系统权限或 Expo 配置后应重新构建。Expo Go 需要与项目 SDK 匹配。浏览器的跨域限制、下载、存储、触感与原生 WebView 存在差异，关键交互请用真机检查。参阅 [Expo 开发指南](https://docs.expo.dev/get-started/start-developing/)。

## 首次使用

总览可切换现货和 U 本位，支持涨跌幅及实时涨跌速。点表头排序，点交易对看 K 线、均线、成交量、盘口与合约数据，长按一行可切换自选。顶部筛选按钮可切换计价币、最低成交额和辅助列，也可以导出当前结果。实时涨速按实际采样秒数折算为每分钟百分比，同时显示区间涨跌。首次进入和断线重连后需等待窗口积累。

放量雷达支持 1m、5m、15m、1h、4h、1d。收盘量比使用最近完整周期的成交额除以前 20 个完整周期的平均成交额。盘中预估按时间进度外推。刚启动时会分批补齐历史，优先自选和高成交额币种。可在工作台的监控健康页查看进度。扫描全市场会增加流量和耗电。

进入「工作台 → 偏好设置 → 数据源」分别选择 U 本位的 REST 和 WebSocket，点保存生效。现货使用 data-api.binance.vision 和 data-stream.binance.vision，合约默认使用 fapi.binance.com 与 fstream.binance.com。如官方线路不可达，可试用 PipAI 第三方镜像 api-dev.pipai.org 与备用地址 fstream.binance.me。第三方会收到公开查询参数，部分统计接口不可用。应用不自动切换线路，也不会将 DeepSeek 密钥发送到行情镜像。iPhone 使用系统网络，直连效果取决于所在网络。

监控、应用内提醒和触感只在前台运行。锁屏或切入后台后断开，返回前台后重连。没有提醒记录列表。信号复盘独立保存最近 200 个样本，按 1 小时、4 小时和 24 小时统计价格表现。错过采样的时段不补造结果。桌面托盘、全局快捷键、开机启动和单独绕过 Windows 系统代理等功能不适用于手机。

## AI 与查询

在「工作台 → 偏好设置 → AI 模型」配置个人 DeepSeek 密钥，可先测试连接并查看可用模型。勾选保存后使用 iOS 钥匙串。发送时会向 DeepSeek 提交问题、最近对话和采集的行情资料，可能产生模型费用。遇到 FRED、BLS、美联储或 BEA 无法连接时，宏观日历会显示缺失来源。数据不完整时，部分宏观提问会停止发送。

数据查询提供 80 项行情接口和 4 项增强资讯入口。增强资讯需单独配置可信 MCP 服务或导入快照。少数历史成交接口需自行提供只读密钥。没有内置服务凭证。数据维护可导出与恢复手机端 JSON 备份，其中包含自选、分组、规则、复盘和对话，请妥善保管。请勿将密钥、备份、个人对话、诊断文件或签名证书提交到仓库。

## 测试与打包

```powershell
npm ci
npm run check
npm test
npx expo export --platform ios --output-dir dist/ios
```

最后一条命令用于检查 iOS 资源打包。真机 IPA 由 GitHub Actions 的「iPhone unsigned IPA」手动构建。工作流只接受公开仓库的 main 分支，使用标准 macos-26 运行器，执行 Expo prebuild、CocoaPods 和 Xcode Release 构建。下载 BMonitor-iOS-unsigned 构件并解压，得到 BMonitor-unsigned.ipa。构件保留 2 天，签名和安装自理。构建后可用 Python 3 运行 `python scripts/verify_ipa.py 路径.ipa` 检查完整性、系统版本和真机架构。

图表使用 [TradingView Lightweight Charts™](https://www.tradingview.com/lightweight-charts/)，Copyright © 2026 TradingView, Inc.，采用 [Apache License 2.0](./licenses/Lightweight-Charts-LICENSE.txt)。其他依赖版本见 package-lock.json。