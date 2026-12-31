<h1 align="center">
  <img src="design/logo.svg" alt="" width="40" height="40" align="middle" />
  明早见 · TillMorn
</h1>

<p align="center"><strong>设好班表，明早几点响一眼就知道，休班绝不乱响。</strong></p>
<p align="center"><a href="README.md">English</a> · 简体中文</p>
<p align="center"><a href="https://tillmorn.beejz.com/">官方网站</a> · <a href="https://tillmorn.beejz.com/design/v17/">v17 设计档案</a></p>

<p align="center">
  <a href="docs/store-launch/zh-CN/app-store/01-next-alarm.png"><img src="docs/store-launch/zh-CN/app-store/01-next-alarm.png" alt="iPhone 首页下次响铃、14 天节奏预览与系统登记状态" width="31%" /></a>
  <a href="docs/store-launch/zh-CN/app-store/02-calendar.png"><img src="docs/store-launch/zh-CN/app-store/02-calendar.png" alt="iPhone 排班月历与单日调整" width="31%" /></a>
  <a href="docs/store-launch/zh-CN/app-store/03-rotation.png"><img src="docs/store-launch/zh-CN/app-store/03-rotation.png" alt="iPhone 轮班循环与分班次响铃编辑" width="31%" /></a>
</p>

<p align="center">
  <a href="docs/store-launch/zh-CN/ipad/01-home-calendar.png"><img src="docs/store-launch/zh-CN/ipad/01-home-calendar.png" alt="iPad 宽屏双栏：首页与排班月历同屏" width="48%" /></a>
  <a href="docs/store-launch/zh-CN/ipad/02-editor.png"><img src="docs/store-launch/zh-CN/ipad/02-editor.png" alt="iPad 分栏编辑：左侧调规则、右侧实时看未来两周预览" width="48%" /></a>
</p>

<p align="center">
  <a href="docs/store-launch/zh-CN/iphone-duo/01-home-calendar.png"><img src="docs/store-launch/zh-CN/iphone-duo/01-home-calendar.png" alt="iPhone Duo 展开大屏首页与月历布局" width="44%" /></a>
  <a href="docs/store-launch/zh-CN/iphone-duo/02-editor.png"><img src="docs/store-launch/zh-CN/iphone-duo/02-editor.png" alt="iPhone Duo 展开大屏轮班编辑与预览" width="44%" /></a>
</p>

<p align="center">
  <a href="#下载">下载</a> · <a href="#从班表到响铃">使用方式</a> · <a href="#支持开发">支持开发</a> · <a href="docs/screens/promo.gif">操作演示 GIF</a>
</p>

明早见（TillMorn）是一款为大小周、轮班、调休补班和自定义班表设计的开源闹钟。设好循环后，首页一眼看到下一次响铃与未来 14 天节奏，休息日自动静默。排班数据全部保存在设备本地，无需注册、无广告。

## 下载

| 渠道 | 入口 |
| --- | --- |
| Android APK | [下载最新正式版](https://github.com/TNT-Likely/tillmorn/releases/latest)。大多数安卓手机选择 `arm64-v8a`。 |
| Android Google Play | [查看封闭测试招募和加入方式](https://github.com/TNT-Likely/tillmorn/issues/1)。 |
| iOS / iPadOS | [安装 TestFlight](https://apps.apple.com/app/testflight/id899247664)，再[加入明早见测试](https://testflight.apple.com/join/9vNcHgha)。 |

0.5.0 版本带来全新视觉改版（6 款质感主题色与温润明暗模式）、原生 **iPad** 与 **iPhone Duo** / 折叠屏自适应双栏布局、升级后的桌面与锁屏小组件，支持简体中文与英文。

通过 GitHub APK 安装的用户，可在 **设置 → 检查更新** 中自助升级。

## 从班表到响铃

1. 在首页新建班组，选择排班规则。同一个班组可以设多个响铃时间，并一键开关整组。
2. 在首页查看下次响铃、未来 14 天节奏和系统登记状态，或在月历查看整月班表。iPad 与 iPhone Duo 展开后支持双栏同屏操作，临时换班可跳过一次或只改当天。
3. 在 **设置 → 试响** 安排一次 30 秒锁屏试响，核对锁屏响铃效果。

| 规则 | 用法 |
| --- | --- |
| 每周几 | 每周固定在选中的星期几响铃，例如周一到周五。 |
| 每 N 周 | 用一个锚点设置大小周等隔周周期。 |
| 每 N 天 | 按固定天数间隔响铃，例如每三天一次。 |
| 轮班循环 | 设置上二休二、早早晚晚休休或自定义循环，为每个班次安排不同的闹钟。 |
| 自定义月历 | 直接选中需要响铃的日期，适合每月变化的班表。 |

班组可按需启用中国大陆法定节假日联动：固定班制自动跳过放假日期并在调休补班日响铃；手动班表按选定日期响铃。节假日数据来自 [holiday-cn](https://github.com/NateScarlet/holiday-cn)。

## 响铃、外观与备份

- **Android** 支持精确闹钟和锁屏全屏响铃界面。可在设置里查看响铃权限，按保活向导完成手机配置。
- **iOS / iPadOS** 在 iOS 26 及以上优先使用系统级 AlarmKit，较早系统自动使用本地通知提醒。
- 桌面小组件实时同步主题色与排班。Android 提供下次响铃、本周节奏、带跳过操作的宽卡和响铃胶囊，iOS 提供小、中、大号及锁屏小组件。
- 支持导出 `.ics` 日历文件及 JSON 本地备份恢复。
- 内置静海蓝、深海蓝、暮紫、玫瑰、松绿、墨青 6 款主题色，明暗外观随系统或手动切换。

## 开发

`packages/core` 是独立的 TypeScript 排班引擎，`apps/mobile` 是 Expo 和 React Native 应用。

使用 Node.js 24 和 pnpm 11。

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm --dir apps/mobile start
```

原生构建与真机调试见 [开发交接](docs/HANDOFF.md)，规则模型与响铃调度见 [技术架构](docs/architecture.md)，商店素材规范见 [商店素材说明](docs/store-launch/README.md)。

GitHub Actions 提供三条发布流程：Release APK 发布签名 APK 和更新清单，Release Play 上传到 Google Play 封闭测试，Release iOS 构建并上传 TestFlight。

## 支持开发

如果明早见帮你把班表和闹钟安排得明明白白，欢迎通过同一作者的捐赠入口支持开发：[蜜蜂记账 BeeCount 捐赠页](https://github.com/TNT-Likely/BeeCount#-捐赠支持)

[问题反馈](https://github.com/TNT-Likely/tillmorn/issues) · [隐私说明](docs/privacy.md) · [AGPL-3.0 许可证](LICENSE)
