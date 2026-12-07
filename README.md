# micro:bit NUS 控制台 Android App

把网页打包成**原生 BLE 的 Android APK**——不依赖浏览器 Web Bluetooth，可装到鸿蒙手机（能装 APK）直接用。

## APK 已编译完成

- **本地文件**：`../nus-app-apk/app-debug.apk`（4.1MB），直接拷到手机安装
- **云端仓库**：https://github.com/LXL16/microbit-nus-app
- **下载**：仓库 → Actions → 最新成功运行 → Artifacts → `microbit-nus-apk`（zip，解压得 `app-debug.apk`）

APK 已验证包含完整结构和蓝牙权限（BLUETOOTH_SCAN/CONNECT/ADVERTISE）。

## 为什么需要 App

- `file://` 打开的 HTML：Chrome 禁止 Web Bluetooth（`navigator.bluetooth` 为 undefined）
- Android WebView：系统不支持 Web Bluetooth
- 普通"HTML 转 APK"在线服务：WebView 套壳，蓝牙不可用
- **本方案**：Capacitor + `@capacitor-community/bluetooth-le` 插件，走原生 BLE，不经过浏览器限制

## 编译（GitHub Actions 云端，无需本地环境）

工程已经配置好，只需三步：

### 1. 上传工程到 GitHub

在 GitHub 新建一个仓库（比如 `microbit-nus-app`），把本目录（`nus-app/`）里的**所有文件**上传进去：
- `package.json`
- `capacitor.config.json`
- `native-entry.js`
- `.github/workflows/build-apk.yml`
- `www/index.html`
- `www/ble-adapter.js`

用 git 命令（在 `nus-app/` 目录）：

```bash
git init
git add .
git commit -m "micro:bit NUS app"
git branch -M main
git remote add origin https://github.com/你的用户名/microbit-nus-app.git
git push -u origin main
```

### 2. 等待自动编译

推送后 GitHub Actions 自动触发（`.github/workflows/build-apk.yml`）：
- 安装 Node/Java/Android SDK
- `npm install` → `npx cap add android` → `npx cap sync`
- 注入蓝牙权限、esbuild 打包插件
- `gradlew assembleDebug` 编译 APK

在仓库页面点 **Actions** 标签，看 `Build micro:bit NUS APK` 工作流。约 5-10 分钟完成。

### 3. 下载 APK 安装

编译成功后，在工作流运行页面底部 **Artifacts** 区下载 `microbit-nus-apk`（zip），解压得到 `app-debug.apk`。

传到鸿蒙手机安装：
- 用数据线拷贝 APK 到手机，用文件管理器打开安装
- 或手机浏览器访问一个能下载 APK 的链接
- 鸿蒙若提示"未知来源"，在设置里允许安装未知应用

## 使用

1. 打开 App，点「连接蓝牙」→ 选 `microbit` → 连接
2. 首次会弹出蓝牙/位置权限申请，**全部允许**（Android 12+ 需要 BLUETOOTH_CONNECT，靠近设备权限）
3. 板子需先复位进 shell（不按 A 键）
4. 功能与网页版相同：
   - 整文件传输：选 `.py` 文件 → 传输 → `RECV_OK` 回执
   - REPL 终端：输入 Python 命令回车
   - 列出文件

## 技术说明

- `www/ble-adapter.js`：适配层，把 Capacitor 原生 BLE 包装成 Web Bluetooth 风格接口，网页代码几乎不用改
- `native-entry.js`：esbuild 入口，把插件打成 IIFE 全局脚本
- 权限：AndroidManifest 注入 `BLUETOOTH_SCAN`/`BLUETOOTH_CONNECT`/`BLUETOOTH_ADVERTISE` + 位置权限（含 `neverForLocation`）
- UUID：NUS 服务 `6e400001`，RX `6e400002`，TX `6e400003`
- APP 是 debug 签名，适合自用；上架应用商店需改签名

## 故障排查

- **编译失败**：看 Actions 日志。常见问题：`npm install` 网络超时（重试）、SDK 许可（workflow 已 setup-android 自动接受）
- **装不上 APK**：鸿蒙需允许"未知来源应用安装"；确认 APK 是 `app-debug.apk`
- **扫不到板子**：手机蓝牙和定位都要开（Android BLE 扫描要求定位）；板子要在 shell 模式广播中
- **连上但没数据**：确认 APP 有蓝牙权限（设置 → 应用 → 权限）
