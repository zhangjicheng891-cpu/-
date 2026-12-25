# 《深蓝漂流》跨端打包说明

本仓库可以把同一套网页游戏打成：

- Android 手机 App（`.apk`）
- iOS 手机 App（`ios/` Xcode 工程 + 未签名构建）
- Windows 桌面 App（`.exe`）
- macOS 桌面 App（`.dmg` / `.zip`）

网页版仍可用 `npm install` 与 `npm run dev` 运行。

## 从 GitHub Actions 下载安装包

公开仓库会在 `push` 到 `main`、Pull Request、以及手动 `workflow_dispatch` 时运行 [`.github/workflows/build-apps.yml`](.github/workflows/build-apps.yml)。

1. 打开 GitHub 仓库的 **Actions** 页。
2. 选择一次 **Build Apps** 运行。
3. 在页面底部 **Artifacts** 下载：
   - `shenlan-piaoliu-android-debug.apk`
   - `shenlan-piaoliu-windows`（NSIS 安装包与便携 `.exe`）
   - `shenlan-piaoliu-macos`（`.dmg` 与 `.zip`）
   - `shenlan-piaoliu-ios-unsigned.zip`
   - `dist-web`（静态网页构建）

这些桌面与 Android 产物默认是 **未签名 / debug** 构建，方便直接试玩。

## Android

CI 产出的是 debug APK。安装到真机时，需要在系统设置中打开 **允许安装未知来源应用**（不同厂商菜单名称略有差异）。

正式上架或对外分发前，请自行生成签名 keystore，并改用 `assembleRelease`。不要把 keystore 密码提交进仓库。

横屏与全屏沉浸已写在 `android/app/src/main/AndroidManifest.xml` 与 `MainActivity` 中。游戏内的 `.glb` 会随 `npx cap sync android` 复制进 WebView 资源目录。

## Windows 与 macOS

桌面版使用 Electron，以便 Windows 与 macOS 共用 Chromium 的 WebGL 2、Three.js 与 Web Audio。

- Windows 首次运行若出现 SmartScreen，可选择 **更多信息 → 仍要运行**。
- macOS 若提示无法验证开发者，请在 Finder 中对 App **右键 → 打开**。

当前 CI 使用 `identity: null`，因此 macOS 包未做 Apple 公证。

### 为什么要用 `app://` 协议

打包后的 Electron 如果直接 `loadFile(dist/index.html)`，页面源是 `file://`。Chromium 会拦截对本地 `.glb` 的 `fetch()`，英雄模型就会全部失败并退回程序化网格。

`electron/main.cjs` 因此：

1. 用 `protocol.registerSchemesAsPrivileged` 注册特权方案 `app`
2. 用 `protocol.handle('app', …)` 从 `dist/` 读文件
3. 给 `.glb` 返回 `Content-Type: model/gltf-binary`

窗口加载 `app://-/index.html`。相对路径的 `models/*.glb` 会解析到同一方案下，11 个英雄模型可以稳定以 HTTP 风格请求加载。

### 本地运行桌面版

```bash
npm install
npm run build
npx electron .
```

Windows / macOS 安装包需在对应系统上构建：

```bash
npx electron-builder --win --publish never
npx electron-builder --mac --publish never -c.mac.identity=null
```

图标源文件在 `build-assets/`，可用 `python3 scripts/make_icons.py` 重新生成。

## iOS

`ios/` 是 Capacitor 生成的 Xcode 工程。当前 Capacitor 8 使用 Swift Package Manager，工程入口是 `ios/App/App.xcodeproj`；若之后生成了 `App.xcworkspace`，CI 会优先使用 workspace。GitHub Actions 的 `ios-unsigned` 任务会在 macOS runner 上做出 **未签名** 的 `.app` 并打成 zip。

把未签名包装进真正的 iPhone，需要：

- 一台 Mac + Xcode，用自己的 Apple ID / 开发者证书签名后安装；或
- Apple Developer 账号走 TestFlight / Ad Hoc；或
- AltStore、Sideloadly 等侧载工具（仍受 Apple 签名与有效期限制）

仅有 Windows 或 Linux 无法完成可安装的 iOS 签名包。

本地同步：

```bash
npm run build
npx cap sync ios
npx cap open ios
```

然后在 Xcode 里选择自己的 Team 进行签名。

## 触控与桌面操作

手机与平板会自动显示虚拟摇杆、右侧滑动视角，以及上浮 / 下潜 / 互动 / 背包按钮。暂停菜单里可以开关触控层。

Windows 与 macOS 仍使用键盘 + 鼠标，并保持 Pointer Lock 视角，不受触控层影响。
