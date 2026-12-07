# micro:bit NUS 控制台 Android App

把控制台打包成**原生 BLE 的 Android APK**——不依赖浏览器 Web Bluetooth，可装到鸿蒙手机（能装 APK）直接用。

## 当前 APK（2026-12-07）

- **本地文件**：`../nus-app-apk/app-debug.apk`（4,114,462 字节），直接拷到手机安装
- **源码**：本仓库 commit `1b745ac`（全屏 shell 界面）
- **云端仓库**：https://github.com/LXL16/microbit-nus-app
- **构建**：GitHub Actions run `47823703090`（BUILD SUCCESSFUL）；仓库 → Actions → 最新成功运行 → Artifacts → `microbit-nus-apk`（zip，解压得 `app-debug.apk`）

APK 已验证包含蓝牙权限（BLUETOOTH_SCAN / CONNECT / ADVERTISE）、新界面资源，以及 `android:windowSoftInputMode="adjustResize"`（二进制 AXML 值 `0x10`）。

## 为什么需要 App

- `file://` 打开的 HTML：Chrome 禁止 Web Bluetooth（`navigator.bluetooth` 为 undefined）
- Android WebView：系统不支持 Web Bluetooth
- 普通"HTML 转 APK"在线服务：WebView 套壳，蓝牙不可用
- **本方案**：Capacitor + `@capacitor-community/bluetooth-le` 插件，走原生 BLE，不经过浏览器限制

## 编译（GitHub Actions 云端，无需本地环境）

工程已配置好，推送 `main` 即自动编译：

1. `npm install`
2. `npx cap add android`
3. 向生成的 `AndroidManifest.xml` 注入蓝牙权限与 `android:windowSoftInputMode="adjustResize"`
4. `npx cap sync android`
5. esbuild 把 `@capacitor-community/bluetooth-le` 打成 IIFE（`www/bluetoothle-bundle.js`），`npx cap copy android`
6. `cd android && ./gradlew assembleDebug`

本机无需 Java / Android SDK / Gradle / Node，约 1-3 分钟完成。

**推送注意**：本机全局 git 配置了 `gh-proxy.com` 的 `insteadOf` 重写，推送时要用直连 GitHub URL；token 需 `repo` + `workflow` 权限，用完不要留在 `.git/config` 里。

## 使用（全屏 shell 界面）

1. 打开 App，点底部「**连接**」→ 在扫描列表里选 `microbit`（按 NUS 服务 UUID 过滤，**不绑定某块板子**）
2. 首次会弹出蓝牙 / 位置权限申请，**全部允许**（Android 12+ 需要 BLUETOOTH_CONNECT / 附近设备权限）
3. 板子需先复位进 shell（不按 A 键），且刷的是配套固件
4. 界面自下而上：按钮栏 → 文件传输栏 → 输入行 → 终端，一屏内完成所有操作，页面不滚动

**两个状态按钮**

- 「连接」/「断开」：一个按钮按连接状态切换
- 「进入 REPL」/「退出 REPL」：一个按钮按 REPL 状态切换，REPL 中高亮

**输入**：按回车或软键盘「发送 / 确认」即执行，没有单独的发送按钮；↑↓ 翻历史；中文输入法选字期间不会误发。

**本地命令**：`help`、`connect`、`disconnect`、`repl`、`exit`（也可 `quit`）、`ls`、`clear`。REPL 模式下其余输入直接作为 Python 发送。`ls` 需在 REPL 中执行（板子 shell 模式只识别 `REPL` / `RECV:` 控制字）。输入 `help` 看完整说明。

**文件传输**：选 `.py` 文件 → 可填板子文件名 → 点「传输」，进度条与状态显示在文件栏，成功后终端显示 `RECV_OK`。需先退出 REPL。

**自动退出 REPL**：点「断开」、输入 `disconnect`、切到后台或退出程序时，App 会先让板子退出 REPL；App 被强杀或掉线时由配套固件的断线兜底自动恢复。板子异常时按复位键，或重连后先点「进入 REPL」再点「退出 REPL」。

> 注意：切到后台也会自动退出 REPL，切回来需要重新点「进入 REPL」。

## 连接范围

App 不绑定设备：任意 micro:bit V2 / nRF52833 板子刷同一份固件即可连，App 不用改、不用配对；每次连接都重新扫描选择，`deviceId` 不持久化。原厂官方固件无 NUS 服务，扫不到。一次只能连一台；多台板子同时上电会出现多个同名 `microbit`，建议一次只上一块。无配对意味着附近任何人都能连上控制板子。

## 技术说明

- `www/index.html`：全屏 shell 界面 + 本地命令解析 + 生命周期自动退出 REPL
- `www/ble-adapter.js`：适配层，把 Capacitor 原生 BLE 包装成 Web Bluetooth 风格接口（**不要随意改动**，含断线监听器去重与 `gatt.connect()` 真实建链的修复）
- `native-entry.js`：esbuild 入口，把插件打成 IIFE 全局脚本
- `.github/workflows/build-apk.yml`：注入蓝牙权限 + `windowSoftInputMode="adjustResize"`
- UUID：NUS 服务 `6e400001`，RX `6e400002`，TX `6e400003`
- 状态栏避让：`viewport-fit=cover` + `env(safe-area-inset-top)`；键盘避让：`visualViewport` + `adjustResize`
- APP 是 debug 签名，适合自用；上架应用商店需改签名

## 故障排查

- **编译失败**：看 Actions 日志。常见问题：`npm install` 网络超时（重试）；不要启用 `setup-android@v3`（会装废弃 tools 包）；Capacitor 7 需 Java 21
- **装不上 APK**：鸿蒙需允许"未知来源应用安装"；确认 APK 是 `app-debug.apk`
- **扫不到板子**：手机蓝牙和定位都要开；板子要在 shell 模式广播中；断开后固件会自动重启广播；确认周围只有一块板子上电
- **连上但没数据**：确认 APP 有蓝牙权限（设置 → 应用 → 权限）
- **进 REPL 后退出 App，板子键盘 / OLED 无反应**：当前固件已内置断线兜底，等几秒应自动恢复；若仍异常按板子复位键
