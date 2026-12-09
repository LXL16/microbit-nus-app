# micro:bit NUS 控制台 Android App

把控制台打包成**原生 BLE 的 Android APK**——不依赖浏览器 Web Bluetooth，可装到鸿蒙手机（能装 APK）直接用。

## 当前 APK（2026-12-08）

- **本地文件**：`../nus-app-apk/app-debug.apk`（4,153,234 字节，SHA-256 `282baf4e771961bc5fdaecba34ca95033b3bdb6ccfdcbd294eb6943c26ff993c`），直接拷到手机安装
- **源码**：本仓库 commit `7770eea`（停止无限循环后不再丢链路、REPL 控制回显归位消息栏；配套固件已同步重刷）
- **云端仓库**：https://github.com/LXL16/microbit-nus-app
- **构建**：GitHub Actions run `47965378969`（`conclusion=success`，artifact `16124588978`）；仓库 → Actions → 最新成功运行 → Artifacts → `microbit-nus-apk`（zip，解压得 `app-debug.apk`）

APK 已验证包含蓝牙权限（BLUETOOTH_SCAN / CONNECT / ADVERTISE）、`WRITE_EXTERNAL_STORAGE`（`maxSdkVersion=28`）、`android:windowSoftInputMode="adjustResize"`（二进制 AXML 值 `0x10`）。包内 `assets/public/index.html` 含 `btnOpen/btnSave/btnRun/btnStop/btnDoc`、`#termout`/`#msg` 双通道、`routeBoard()` 按行分流（含 `NUS REPL `）、裸提示符保留、`ackBuffer += s` 原样累积、`#doc`/`#docbody`/`#docselect` 说明面板与 `docText` 内嵌整份使用说明（1272 行 / 约 59 KB）、`window.NUSSave.save`、`data:` URL 兜底、`openfile.value` 两处清空、`rows="20"`、`~RUN~`、`MAX_CODE_BYTES`、等分布局 CSS 与 `/flash/_r.py` 说明；`classes.dex` 内含 `NUSSave` / `MainActivity` / `MediaStore` / `writeToDownloads` / `setDownloadListener` / `reportSave` 与 Toast 文案；`ble-adapter.js` 与本地源码归一化换行后完全一致。

## 为什么需要 App

- `file://` 打开的 HTML：Chrome 禁止 Web Bluetooth（`navigator.bluetooth` 为 undefined）
- Android WebView：系统不支持 Web Bluetooth
- 普通"HTML 转 APK"在线服务：WebView 套壳，蓝牙不可用
- **本方案**：Capacitor + `@capacitor-community/bluetooth-le` 插件，走原生 BLE，不经过浏览器限制

## 编译（GitHub Actions 云端，无需本地环境）

工程已配置好，推送 `main` 即自动编译：

1. `npm install`
2. `npx cap add android`
3. 覆写生成的 `MainActivity.java`，注入原生保存桥接（`NUSSave` JS 接口 + `DownloadListener` + `MediaStore.Downloads`），并向 Manifest 注入 `WRITE_EXTERNAL_STORAGE`（`maxSdkVersion=28`）
4. 向生成的 `AndroidManifest.xml` 注入蓝牙权限与 `android:windowSoftInputMode="adjustResize"`
5. `npx cap sync android`
6. esbuild 把 `@capacitor-community/bluetooth-le` 打成 IIFE（`www/bluetoothle-bundle.js`），`npx cap copy android`
7. `cd android && ./gradlew assembleDebug`

本机无需 Java / Android SDK / Gradle / Node，约 1-3 分钟完成。

**推送注意**：本机全局 git 配置了 `gh-proxy.com` 的 `insteadOf` 重写，推送时要用直连 GitHub URL；token 需 `repo` + `workflow` 权限，用完不要留在 `.git/config` 里。凭据管理器里只有 `git:https://x-access-token@github.com` 存有 PAT，因此推送 URL 要带 `x-access-token` 用户名（密码由 helper 提供），否则会报 `could not read Username`。

## 使用（代码编辑 + 终端 shell 界面）

1. 打开 App，点底部「**连接**」→ 在扫描列表里选 `microbit`（按 NUS 服务 UUID 过滤，**不绑定某块板子**）
2. 首次会弹出蓝牙 / 位置权限申请，**全部允许**（Android 12+ 需要 BLUETOOTH_CONNECT / 附近设备权限）
3. 板子需先复位进 shell（不按 A 键），且刷的是配套固件
4. 界面自上而下：标题栏 → 「打开 / 保存 / 运行 / 停止 / 说明」→ **代码编辑区** → **终端面板**（上半 `#termout` 显示代码执行结果，下半 `#msg` 是 3 行消息栏）→ 文件传输栏 → 「连接 / 进入 REPL」按钮栏。五个工具条按钮平分一行（`white-space:nowrap`，窄屏不换行；「打开 .py」缩短为「打开」以容纳第 5 个按钮），编辑区与终端面板**各占两者合计高度的一半**，都带同样的 1px 圆角边框；消息栏高度从原终端区域里扣，容器 `overflow:hidden`，整页不滚动。点「说明」打开覆盖式全屏面板：整份《使用说明》纯文本可滚动，顶部下拉目录（105 条）跳转章节，右上「关闭」返回；面板在 `#app` 之外，不占用编辑/终端区域。

**代码编辑与运行**

- 编辑区是 20 行 `textarea`，可直接输入/粘贴多行 Python；普通回车换行，`Ctrl+Enter` 运行，`Ctrl+↑/↓` 翻历史。
- 「打开 .py」用与文件传输栏同类的 `<input type="file">` 从手机选文件载入编辑，并把文件名填进「板子文件名」。点击时先清 `openfile.value`，读完在 `change` 的 `finally` 里再清一次，因此**重复选同一个 .py 也能重新载入**（此前 `value` 不清时浏览器不再触发 `change`）。
- 「保存」在「打开 .py」右边：默认文件名取最近打开的文件名，其次取「板子文件名」，都没有则用 `code.py`（自动补 `.py`）。**原生桥接**：优先调 `window.NUSSave.save(name, base64)`，由 `MainActivity` 写入系统「下载」目录（Android 10+ 走 `MediaStore.Downloads`，同名自动加 `(1)`，成功后 Toast 提示）；桥接对象不可用时退到 `data:` URL + `<a download>` 交给 `DownloadListener`；桌面浏览器仍走已验证的 Blob 下载。不写板子、不需蓝牙、不引入 `@capacitor/filesystem`、无新增 npm 依赖；空编辑区只提示。
- 「运行」把整段代码发给板子：先必要时退出 REPL，发 `~RUN~`，逐行限速传输，收 `RECV_OK` 后由固件 `exec()` 执行并回传输出，**运行后停留在 REPL**。代码上限 8KB；结果必须显式 `print`（`exec` 不回显表达式值）。
- 临时脚本固定为板子 flash 文件系统里的 `/flash/_r.py`，每次运行覆盖。板子由 `_boot.py` 挂载 64 KiB LFS2 到 `/flash` 并 `chdir` 进去。
- 「停止」发送 Ctrl-C 中断正在运行的用户代码；REPL 空闲时只刷新提示符，不会打断 REPL、不会导致断连或掉广播。
- 单行且命中本地命令（`help` / `connect` / `disconnect` / `repl` / `exit` / `quit` / `ls` / `clear`）时才走本地解析，其余一律当作代码运行。

**两个状态按钮**

- 「连接」/「断开」：一个按钮按连接状态切换
- 「进入 REPL」/「退出 REPL」：一个按钮按 REPL 状态切换，REPL 中高亮

**文件传输**：选 `.py` 文件 → 可填板子文件名 → 点「传输」，进度条与状态显示在文件栏，成功后终端显示 `RECV_OK`。需先退出 REPL；`~RECV:名字~` 控制字需 ≤20 字节。

**自动退出 REPL**：点「断开」、输入 `disconnect`、切到后台或退出程序时，App 会先让板子退出 REPL；App 被强杀或掉线时由配套固件的断线兜底自动恢复。板子异常时按复位键，或重连后先点「进入 REPL」再点「退出 REPL」。

> 注意：切到后台也会自动退出 REPL，切回来需要重新点「进入 REPL」。

## 连接范围

App 不绑定设备：任意 micro:bit V2 / nRF52833 板子刷同一份固件即可连，App 不用改、不用配对；每次连接都重新扫描选择，`deviceId` 不持久化。原厂官方固件无 NUS 服务，扫不到。一次只能连一台；多台板子同时上电会出现多个同名 `microbit`，建议一次只上一块。无配对意味着附近任何人都能连上控制板子。

## 技术说明

- `www/index.html`：20 行代码编辑区 + 等分终端面板（同款边框，内含 `#termout` 代码输出与 3 行 `#msg` 消息栏）+ 打开/保存/运行/停止/说明 五个按钮 + `routeBoard()` 按行分流协议/提示符（含 `NUS REPL `）+ 内嵌整份《使用说明》的说明面板（`#doc`/`docText`/`plainDoc()`/目录下拉）+ 原生桥接优先的保存（桌面 Blob / 原生 data: 兜底）+ 本地命令解析 + 生命周期自动退出 REPL
- `www/ble-adapter.js`：适配层，把 Capacitor 原生 BLE 包装成 Web Bluetooth 风格接口（**不要随意改动**，含断线监听器去重与 `gatt.connect()` 真实建链的修复）
- `native-entry.js`：esbuild 入口，把插件打成 IIFE 全局脚本
- `.github/workflows/build-apk.yml`：注入蓝牙权限、`windowSoftInputMode="adjustResize"`、`WRITE_EXTERNAL_STORAGE`，并生成 `MainActivity.java` 原生保存桥接（`NUSSave` + `DownloadListener` + `MediaStore.Downloads`）
- UUID：NUS 服务 `6e400001`，RX `6e400002`，TX `6e400003`
- 状态栏避让：`viewport-fit=cover` + `env(safe-area-inset-top)`；键盘避让：`visualViewport` + `adjustResize`
- APP 是 debug 签名，适合自用；上架应用商店需改签名
- **配套固件（2026-12-08 已重刷）**：`microbit_port/microbit_v2_ble_hid_shell.hex`，1,216,500 字节，SHA-256 `904803a7f226980c924b0f874539e5c2ff149898953a698697ffe492a2a373ee`，`text 286564`。消除 REPL 控制行回显；Ctrl-C 改在纯 C 的 GATTS write 分支消费、不进 SWI2 的 Python 回调，修复停止后断连与板子不可发现（问题 61）；新增显示抽象层 `screen.py`，**未接屏幕时也能开 NUS、手机可扫描连接，且完全不扫 BLE 键盘**（问题 62）。ST7586S（240×160、4 阶灰度、SPI）驱动框架已就位、引脚待定。细节见 `microbit_port/项目总结.md`。本 APK 需与该固件配套。

**App 内置《使用说明》**：`www/index.html` 的 `<script type="text/plain" id="docText">` 是构建时把 `../microbit_port/使用说明.md` **全文内嵌**的快照（该文档不在本仓库，CI 取不到，只能本地生成后再编译）。当前快照对应本文档约 1361 行 / 73 KB（示例代码已改走 `screen` 抽象层，并含 2026-12-09 工具链重装说明）。面板用 `plainDoc()` 做轻量 Markdown 清理（去粗体/行内代码/链接语法/代码围栏，标题转 `■ ` 层级），逐行 `textContent` 渲染无 XSS 风险，顶部下拉目录按标题生成并用 `scrollIntoView` 跳转。文档更新后需重新注入再推送编译：

```bash
cd <工作区根目录>
python3 - <<'PY'
import re
p = 'nus-app/www/index.html'
doc = open('microbit_port/使用说明.md', encoding='utf-8').read().replace('\r\n', '\n')
doc = '\n'.join(l.rstrip() for l in doc.split('\n'))
s = open(p, encoding='utf-8').read()
s, n = re.subn(r'(<script type="text/plain" id="docText">\n).*?(\n</script>)',
               lambda m: m.group(1) + doc + m.group(2), s, count=1, flags=re.S)
assert n == 1
open(p, 'w', encoding='utf-8', newline='').write(s)
PY
```

本机 `python3` 若指向 WindowsApps stub（直接 exit 49、无任何输出），用等价的 Git Bash perl 版本：

```bash
cd <工作区根目录>
perl -e '
local $/;
open(my $h, "<:raw", "nus-app/www/index.html") or die $!; my $s=<$h>; close $h;
my $tag = "<script type=\"text/plain\" id=\"docText\">\n";
my $m = index($s, $tag) + length($tag);
my $e = $m + index(substr($s, $m), "\n</script>");
die "no doc block\n" if $m < length($tag) || $e == $m;
open(my $d, "<:raw", "microbit_port/\x{4f7f}\x{7528}\x{8bf4}\x{660e}.md") or die $!;
my $doc = <$d>; close $d;
$doc =~ s/\r\n/\n/g; $doc =~ s/[ \t]+$//mg; $doc =~ s/\n+\z//;
open(my $o, ">:raw", "nus-app/www/index.html") or die $!;
print $o substr($s,0,$m) . $doc . substr($s,$e); close $o;
'
```

注入后校验：`grep -c '^<script type="text/plain" id="docText">' www/index.html` 应为 1；`grep -c 'ssd1306.draw_screen' www/index.html` 应为 0（`id="docText"` 在文档正文里也被提及一次，所以要用行首锚定）。

## 故障排查

- **编译失败**：看 Actions 日志。常见问题：`npm install` 网络超时（重试）；不要启用 `setup-android@v3`（会装废弃 tools 包）；Capacitor 7 需 Java 21
- **装不上 APK**：鸿蒙需允许"未知来源应用安装"；确认 APK 是 `app-debug.apk`
- **扫不到板子**：手机蓝牙和定位都要开；板子要在 shell 模式广播中；断开后固件会自动重启广播；确认周围只有一块板子上电。旧版在 REPL 空闲时点「停止」会因未捕获的 KeyboardInterrupt 卡死主循环、关掉广播；当前固件已修复（空闲时只刷新提示符）。
- **连上但没数据**：确认 APP 有蓝牙权限（设置 → 应用 → 权限）
- **进 REPL 后退出 App，板子键盘 / OLED 无反应**：当前固件已内置断线兜底，等几秒应自动恢复；若仍异常按板子复位键
- **点「保存」后没有 Toast / 下载目录找不到 .py**：`02102a5` 版 JS 桥接路径漏调 Toast（文件其实已保存），本版已修，成功时弹「已保存 xxx.py 到下载目录」、失败弹「保存失败: ERR: ...」，消息栏也打印文件名和字节数。若仍没有文件：先看消息栏是否报 `[保存失败: ERR: ...]`；确认装的是本版 APK（4,153,234 字节）；同名文件会存为 `xxx (1).py`。更早的纯前端 APK 的 `a[download]` + Blob 在 WebView 里被静默忽略，属已修复问题。
