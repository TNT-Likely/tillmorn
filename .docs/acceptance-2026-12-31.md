# 明早见 v17 对齐验收

对照 [v17 设计稿](../design/v17-complete.html) 和 `v0.5.0`（`c596fb0`）。Android 使用隔离应用 `com.tntlikely.zhouerfuqi.v17qa` 与独立班表。iOS 使用临时 iOS 27.3 模拟器。截图保存在本机 `.tools/shots/tillmorn-v17-parity/`。

## 构建及静态检查

- PASS — Android `:app:assembleRelease`，`0.5.0-v17-qa` / `1798731000`，ARM64 APK SHA-256 `cdac86596220890650ef65bb6c993399f30139f9985d6c6df0d0807fd24845b1`。折叠屏修正版 `1798731001`，ARM64 APK SHA-256 `8b2e0d0e515baff21a95f2a8643b190257e367ebd9428c646b9a37463bb65236`。
- PASS — Xcode 27.3 Release 模拟器构建 `com.tntlikely.zhouerfuqi` / `1794758803`，含 WidgetKit 扩展。最后一次构建的 `main.jsbundle` SHA-256 `06229e8825c48fdc10d81cfa4a68d660705b2f9018ee054560d396cfc847f09f`。NextAlarmWidget 也通过 arm64 iOS 设备目标构建。
- PASS — 移动端 TypeScript 检查，核心调度测试 18/18，`git diff --check`。

## 设备及交互

| 验收项 | 状态 | 依据 |
| --- | --- | --- |
| Android 手机编辑 | PASS | 时、分两列滚轮；`07:00 → 06:59`；滚动前后底部保存栏均可见。旧班组仅改时间同样显示未来五天核对，确认后首页更新。`handset-wheel-0659.png`、`handset-save-*.png`、`handset-fixed-review.png` |
| Android 手机月历 | PASS | 首页上方出现圆角月历及遮罩，关闭后回到首页。手工班组的取消和核对按钮固定在滚动区外，新增 1 月 3 日后通过核对保存，日历显示该日 07:00 响铃。`handset-calendar-drawer.png`、`handset-manual-footer.png` |
| Android 四款桌面小组件及倒计时 | PASS | 启动器列出四款，添加渐变「下次响铃」后倒计时持续更新。`android-widget-picker.png`、`android-widget-countdown.png` |
| Android 小组件跳转 | PASS | 首包两次点击未观察到跳转。修正版从普通桌面点按已放置的「下次响铃」，月历打开并选中 1 月 1 日，显示 07:00 响铃。`android-widget-calendar-jump.png` |
| Android 折叠屏 | PASS | 首包展开时左栏约占四分之三。修正版 `1798731001` 在 180° 及 90°、2076×2152 下两栏等宽，分界与 x=1038 的铰链对齐；合上恢复单栏并保留月历入口。`android-fold-{open,half-open,closed}-fixed.png` |
| 华为 HarmonyOS 4.2 锁屏 | BLOCKED | 隔离包设置已显示「需手动确认」后台弹窗。连接的真机正被使用，本轮隔离包未做锁屏响铃；之前 `0.5.0` 正式包已验证开启该权限后自动亮屏全屏。 |
| 试响安排 | PASS | Android 设置中的试响显示到秒，预览链接位于按钮下方。最新 iPad 构建从最多 30 秒开始倒数，并验证取消反馈。`handset-trial-seconds.png`、`ipad-trial-seconds.png` |
| Android 模拟器锁屏试响和滑停 | PASS | Swipe 锁设置下安排试响，锁屏后系统发布全屏通知并在 391ms 内显示 `AlarmActivity`。页面显示主题光晕和「稍后 9 分钟」。向右滑动停止后回到系统锁屏。`handset-native-alarm.png` |
| Android 实际稍后 | PASS | 在折叠屏模拟器从试响通知进入原生响铃页，点「稍后 9 分钟」关闭页面。`dumpsys alarm` 确认登记了 9 分钟后的 `RTC_WAKEUP` 闹钟。`android-native-snooze-test.png` |
| iPhone Duo 布局与编辑 | PASS | 外屏单栏；展开到 180° 后同时显示首页与月历。外屏通过双滚轮和五天核对保存 `07:01`。`duo-{outer,inner,time-wheel,review}.png` |
| iPad 布局 | PASS | 竖屏为顶部双卡与下方大月历，横屏为左栏首页与右侧月历。系统窗口缩到 569pt 时切换单栏，480pt 内容列居中，两侧留白对称。`ipad-portrait.png`、`ipad-landscape.png`、`ipad-narrow-569pt.png` |
| iPad 班次与「调」同时显示 | NOT_RUN | 可进入单日调整并使用时间选择器；尚未通过周期班组完成同格复验。 |
| iOS AlarmKit 稍后 | BLOCKED | Duo 模拟器的 `mobiletimerd` 报告 AlarmKit 授权被拒；试响可进入通知路径。 |
| iOS 小组件与 StandBy | BLOCKED | Duo 和 iPad 均可进入主屏编辑，但点「添加小组件」后回到应用，未能放置验证。锁屏小组件及低光 StandBy 尚未验证。 |

iOS 真实响铃的外观由 AlarmKit 渲染。较早的 iOS 使用时间敏感通知，支持 AlarmKit 的系统在 Live Activities 可用时提供 9 分钟稍后。Android 新建响铃通知通道时使用闹钟音频流；升级时沿用设备上已保存的通知通道设置。
