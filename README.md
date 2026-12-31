<h1 align="center">
  <img src="design/logo.svg" alt="" width="40" height="40" align="middle" />
  TillMorn
</h1>

<p align="center"><strong>A calm shift alarm for schedules that change.</strong></p>
<p align="center">English · <a href="README.zh-CN.md">简体中文</a></p>
<p align="center"><a href="https://tillmorn.beejz.com/en/">Official website</a> · <a href="https://tillmorn.beejz.com/design/v17/">v17 design archive</a></p>

<p align="center">
  <a href="docs/store-launch/en-US/app-store/01-next-alarm.png"><img src="docs/store-launch/en-US/app-store/01-next-alarm.png" alt="Next alarm, 14-day rhythm strip, and system registration status on iPhone" width="31%" /></a>
  <a href="docs/store-launch/en-US/app-store/02-calendar.png"><img src="docs/store-launch/en-US/app-store/02-calendar.png" alt="Monthly shift calendar with workdays, days off, and overrides on iPhone" width="31%" /></a>
  <a href="docs/store-launch/en-US/app-store/03-rotation.png"><img src="docs/store-launch/en-US/app-store/03-rotation.png" alt="Rotating shift editor with per-shift alarm times on iPhone" width="31%" /></a>
</p>

<p align="center">
  <a href="docs/store-launch/en-US/ipad/01-home-calendar.png"><img src="docs/store-launch/en-US/ipad/01-home-calendar.png" alt="Side-by-side Home and monthly calendar layout on iPad" width="48%" /></a>
  <a href="docs/store-launch/en-US/ipad/02-editor.png"><img src="docs/store-launch/en-US/ipad/02-editor.png" alt="Split-view shift editor with live 14-day preview on iPad" width="48%" /></a>
</p>

<p align="center">
  <a href="docs/store-launch/en-US/iphone-duo/01-home-calendar.png"><img src="docs/store-launch/en-US/iphone-duo/01-home-calendar.png" alt="Unfolded Home and calendar canvas on iPhone Duo" width="44%" /></a>
  <a href="docs/store-launch/en-US/iphone-duo/02-editor.png"><img src="docs/store-launch/en-US/iphone-duo/02-editor.png" alt="Unfolded shift rotation editor on iPhone Duo" width="44%" /></a>
</p>

<p align="center"><a href="docs/screens/promo.gif">Watch the demo (GIF, Simplified Chinese)</a></p>

Set a repeating shift rotation, alternating weekends, or pick exact dates on a calendar. TillMorn (明早见) schedules your alarms from that plan, previews your next 14 days at a glance, and stays quiet on days off. All schedules remain locally on your device—no account, no ads, no tracking.

## Download

| Platform | Where to find it |
| --- | --- |
| Android APK | [Latest stable APK](https://github.com/TNT-Likely/tillmorn/releases/latest). Most Android phones use `arm64-v8a`. |
| Android on Google Play | [Closed test enrollment](https://github.com/TNT-Likely/tillmorn/issues/1). |
| iOS & iPadOS | [Join the public TestFlight beta](https://testflight.apple.com/join/9vNcHgha). |

Version 0.5.0 introduces the redesigned single-accent interface (6 curated themes in light and dark mode), native two-column layouts for **iPad** and **iPhone Duo** / foldables, upgraded Home Screen and Lock Screen widgets, and full English & Simplified Chinese support.

## How it works

1. Choose weekdays, alternating Saturdays, a repeating rotation (such as 2 on, 2 off or early/late/off), or individual dates on the calendar. Assign each shift its own alarm times.
2. Check your next alarm and 14-day shift rhythm on the Home screen. On iPad and unfolded iPhone Duo, view Home and the monthly calendar side by side—skip an alarm or adjust a single day without altering the rest of your cycle.
3. Open **Settings → Test alarm** to verify lock-screen ringing on your device.

On iOS 26 and later, TillMorn uses AlarmKit when alarm permission is granted; earlier versions use local notifications. On Android, exact alarms and full-screen lock-screen ringing depend on the device and its permission settings.

You can export any month as an `.ics` calendar file, or back up and restore your schedules via JSON.

Android offers four Home Screen widgets for your next alarm, weekly rhythm, the two together with a skip action, and a slim next-alarm capsule.

## Development

The mobile app uses Expo and React Native. The pure-TypeScript scheduling engine lives in `packages/core`. Use Node.js 24 and pnpm 11.

```bash
pnpm install --frozen-lockfile
pnpm test
pnpm --dir apps/mobile start
```

[Report an issue](https://github.com/TNT-Likely/tillmorn/issues) · [Privacy policy](docs/privacy.md) · [Support the developer](https://github.com/TNT-Likely/BeeCount#-捐赠支持) · [AGPL-3.0 license](LICENSE)
