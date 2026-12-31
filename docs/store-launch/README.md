# 明早见（TillMorn）商店发布素材

中文设备名为 **明早见**，App Store 简体中文标题（`zh-Hans`）为 **明早见 - 排班闹钟**，Google Play 简体中文标题（`zh-CN`）为 **明早见：排班闹钟**。英文设备名为 **TillMorn**（取 *until morning* 之意，呼应“明早见”），App Store 与 Google Play 英文标题（`en-US`）均为 **TillMorn: Shift Alarm**。中文商店面向大小周、调休和轮班用户，英文商店以轮班周期、14 天节律与下次响铃为主。

| 商店语言 | 可粘贴文案 | App Store iPhone 6.9" (`1320×2868`) | App Store iPad 13" (`2732×2048`) | App Store iPhone Duo (`2007×2853` / `2853×2007`) | Google Play (`1080×1920` + `1024×500`) |
| --- | --- | --- | --- | --- | --- |
| 简体中文 | [中文文案](zh-CN/listing.md) | [zh-CN/app-store/](zh-CN/app-store/) | `zh-CN/ipad/` | `zh-CN/iphone-duo/` | [zh-CN/google-play/](zh-CN/google-play/) |
| English (U.S.) | [英文文案](en-US/listing.md) | [en-US/app-store/](en-US/app-store/) | `en-US/ipad/` | `en-US/iphone-duo/` | [en-US/google-play/](en-US/google-play/) |

App Store 的标题横幅用昼夜交替表现轮班，中英文共用；搜索结果图展示对应语言的「下一次响铃」卡片（成品文件名沿用 `Render.swift` 输出命名）。[标题横幅](app-store-creative/rosterwake-header.png) · [英文搜索图](app-store-creative/rosterwake-search-en-US.png) · [简中搜索图](app-store-creative/rosterwake-search-zh-CN.png) · [设计源文件与导出方法](../../design/app-store-creative/README.md)

隐私政策使用 [仓库中的双语隐私政策](https://github.com/TNT-Likely/tillmorn/blob/main/docs/privacy.md)，支持地址使用 [GitHub Issues](https://github.com/TNT-Likely/tillmorn/issues)，项目主页为 [TNT-Likely/tillmorn](https://github.com/TNT-Likely/tillmorn)。商店发布时填写已公开可访问的对应地址。Google Play 的应用图标使用 [512 像素 PNG](google-play-icon.png)，iOS 图标从 App 自带资源获取。

App Store Connect 的简体中文对应 `zh-Hans`，Google Play 对应 `zh-CN`。两个商店的美国英语均对应 `en-US`。

## 截图顺序

1. 下次响铃与 14 天节律。展示首页的注册状态、下一次实际响铃与未来 14 天响铃节律总览。
2. 月历。展示工作日、休息日和单日排班微调。
3. 轮班编辑。展示给不同班次分别设置响铃时间的入口。
4. 试响与个性化。展示设置中的锁屏试响入口、6 套精选主题色与外观模式。

## 审核备注

```text
TillMorn is a local-first shift-scheduling alarm app that supports iPhone, iPad (including split-screen multitasking), and iPhone Duo.
On first launch, choose a schedule template, review the next alarm and 14-day rhythm preview, and enable it.
For a quick check, open Settings and use the lock-screen alarm test. Allow alarms or notifications if prompted, then lock the device and wait for the short countdown. The app shows the scheduled delivery method in Settings.
No account is required. Shift schedules are stored locally on the device.
```

## 尺寸与规格说明

- **App Store 三套截图规格**：
  - **iPhone 6.9 英寸**：`zh-CN/app-store/` 与 `en-US/app-store/`，竖屏 `1320 × 2868` px。
  - **iPad 13 英寸**：`zh-CN/ipad/` 与 `en-US/ipad/`，横屏 `2732 × 2048` px。
  - **iPhone Duo**：`zh-CN/iphone-duo/` 与 `en-US/iphone-duo/`，竖屏 `2007 × 2853` px 或横屏 `2853 × 2007` px（使用 iOS 27.1 SDK 及以上送审时需提供）。
  - 参考：[Apple 截图规格](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
- **Google Play 素材规格**：
  - `512 × 512` px 应用图标（`google-play-icon.png`）、`1024 × 500` px 置顶大图（`feature-graphic.png`）及四张 `1080 × 1920` px 手机截图（`01-*.png` ~ `04-*.png`）。
  - 权限声明可用设置里的试响演示作证据，按发布构建核对精确闹钟和全屏意图用途。参考：[Play 素材规格](https://support.google.com/googleplay/android-developer/answer/9866151)
