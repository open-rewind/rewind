# 开发与构建

## 日常开发

首次运行见 [README 的快速开始](../README.md#快速开始)。

Debug 使用 Metro。长按首页菜单图标可打开开发菜单并重新加载应用。仓库包含宿主和独立 MIDI 引擎两个 Android 应用。单独构建或安装宿主时，在仓库根目录指定 `:app`。Windows 和 macOS 共用同一 [Android 脚本](../scripts/android.mjs)。

```sh
node scripts/android.mjs :app:assembleDebug
node scripts/android.mjs :app:installDebug
```

单独通过 Gradle 安装 Debug 到 USB 真机时，还需将设备端口转发到 Metro。使用默认端口时执行 `adb reverse tcp:8081 tcp:8081`。连接多台设备时，先用 `adb devices` 查看序列号，再将 `adb -s SERIAL reverse tcp:8081 tcp:8081` 中的 `SERIAL` 替换为目标设备序列号。`pnpm android` 会尝试自动配置转发。

## 独立构建

```sh
pnpm android:build:standalone
pnpm android:install:standalone
```

`standalone` 由 React Native Gradle 插件打包 JS、图片和 Hermes 字节码，使用本机开发签名，供验证脱离 Metro 运行。APK 输出在 `android/app/build/outputs/apk/standalone/`。当前 `release` 未配置发布签名，`standalone` 也不作为正式发布包。

Wrapper 的换行规则见 [.gitattributes](../.gitattributes)。`gradlew` 在 Git 中保留可执行权限。

## 本地音源包

### 完整 Cordis 插件包

完整插件入口声明 `manifest`（`id`、`name`、`version`、`apiVersion: 3`），并导出 `apply(ctx, config)`。可同时导出 `inject` 和符合 Standard Schema 的 `Config`。插件包在 Hermes 中执行，使用宿主提供的 React、React Native、Cordis 和公共 SDK 实例。

```sh
node packages/plugin-sdk/development-key.mjs .cache/plugins/test.pem
node packages/plugin-sdk/pack-plugin.mjs /绝对路径/plugin.tsx .cache/plugins/plugin.orp .cache/plugins/test.pem
```

打包器处理 TS/TSX、纯 JS 依赖与图片导入，图片以 data URI 随包保存。新增原生模块需要 Android 实现，不能随 JS 包自动加载。完整插件包采用与旧音源包相同的签名容器，安装记录独立保存，不迁移旧插件。原生安装存储校验签名并原子替换记录，更新保留配置与停用状态，普通卸载保留插件业务数据。

完整插件的安装存储回归位于 `PluginPackagesTest`，SDK 构建回归位于 `packages/plugin-sdk/pack-plugin.test.mjs`。运行时与应用组合的接入进度见[架构约束](architecture.md)。

先在仓库根目录安装依赖，再打包 SDK。首次本地验收时创建测试密钥，后续更新复用该密钥。

```sh
mkdir -p .cache/plugins
pnpm --filter @openrewind/plugin-sdk pack --pack-destination "$PWD/.cache/plugins"
node packages/plugin-sdk/development-key.mjs .cache/plugins/test.pem
```

生成签名包时使用同一份模板源码。

```sh
node packages/plugin-sdk/pack.mjs templates/music-source/source.ts .cache/plugins/source.orp .cache/plugins/test.pem
```

将 `templates/music-source/source.ts` 和生成的 `.cache/plugins/source.orp` 放入设备的 Download 目录。两者的插件 ID 相同，可在两个独立模拟器中分别通过「插件管理 → 导入插件」安装。搜索 `Jazz`，将《Jazz in Paris》加入本地歌单，从歌单点播。播放示例媒体需要联网。[两条路径的设备记录](validation-history.md#2026-11-21--api-24-音源双路径)

作者复制整个 [music-source 模板](../templates/music-source/)，包括隐藏的 `.github` 目录。模板中的 SDK 地址预留给固定版本的 GitHub Release 附件。本地验证模板时，把副本中 `@openrewind/plugin-sdk` 的依赖值改为 `file:` 加上刚生成的 `.tgz` 绝对路径。在副本目录运行 `npm install`、`npm run check`，再用生成的密钥运行 `npm run build -- /绝对路径/test.pem openrewind-index.json v1.0.0`。末尾标签须与源码声明中的版本匹配。输出为 `source.orp` 和发行索引，签名覆盖声明与可执行代码。

[模板工作流](../templates/music-source/.github/workflows/plugin.yml)用于作者自己的仓库。推送与声明版本匹配的 `v` 前缀标签后，工作流使用仓库 secret `PLUGIN_SIGNING_KEY` 中的 PEM 私钥签名，并为该标签创建附带签名包和索引的 GitHub Release。

### 页面扩展

将[电台示例](../templates/extension/source.ts)复制到独立作者项目，安装本地打出的 SDK 压缩包和 TypeScript 5.9.3。使用 pnpm 11 时，安装 SDK 可对 esbuild 指定 `--allow-build=esbuild`。运行 `pnpm exec tsc --noEmit --strict --module nodenext source.ts`，再运行 `pnpm exec rewind-pack source.ts station.orp /绝对路径/test.pem`。从「插件管理 → 导入插件」安装签名包，点「独立电台」打开页面并收藏电台。关闭并重新打开页面可以读回收藏。升级时提高声明版本并复用签名密钥。

从电台目录的「夜间」分区打开「深夜电台」，按 Android 返回键核对目录位置。详情页在清单声明为 `entry: false`，首页菜单显示电台目录。

用同样的步骤独立打包[电台笔记](../templates/extension/station-notes.ts)。两个包均已加载时，从「电台目录」点「记录本次收听」，再打开「电台笔记」核对记录。卸载「独立电台」时先取消一次，确认收藏仍在。确认卸载后，电台入口撤回，笔记仍可读。重新导入电台包，目录应显示未收藏并恢复一个笔记操作。

验证必需插槽时，在笔记声明中把同一目标加到 `requiresSlots`，提高笔记版本并用原密钥签名更新。尝试将电台改为不兼容的插槽大版本，安装器应指出依赖它的笔记包。卸载电台时核对确认范围同时列出笔记和电台。

## 原生引擎验收

在仓库根目录运行以下命令，为 ARM64 设备构建宿主、Android 仪器测试及独立的 MIDI 引擎 APK。

```sh
node scripts/android.mjs :app:assembleStandalone :app:assembleStandaloneAndroidTest :midi-engine:assembleDebug -PreactNativeArchitectures=arm64-v8a
```

安装宿主和对应的测试 APK 后，可运行下列仪器测试。`onlineUrl` 指定公开仓库，联网用例会核对实际返回的仓库名；省略该参数会跳过这个用例。

```sh
adb shell am instrument -w -e onlineUrl https://api.github.com/repos/open-rewind/rewind io.github.openrewind.test/androidx.test.runner.AndroidJUnitRunner
```

在 Android 系统安装器确认安装 MIDI 引擎后，进入「插件管理 → 连接 Android 播放引擎」，核对权限及签名，再将其设为当前引擎。在本地音乐库播放同一 MIDI 文件，用 `adb shell dumpsys media_session` 核对活动服务和播放位置。锁屏后通过 `adb shell media dispatch next` 检查切歌。停止引擎进程后从播放界面重试，在 Android 应用信息中卸载引擎后核对下游插件和歌单。[设备记录](validation-history.md#2026-11-21--官方插件与独立-midi-引擎)

API 36 使用 `adb shell cmd media_session dispatch next`。核对新版文件曲目标识时，用新版宿主依次连接旧、新两份引擎。新版引擎接收标识并验证请求元数据中的 URI，可从 `RewindEngine` 日志核对入口。用 `dumpsys audio` 检查焦点所在 UID，用 `dumpsys activity` 核对系统 URI 授权。[文件引擎验收](validation-history.md#独立文件引擎)

## 覆盖安装与签名

APK 内的插件和独立签名包共用 SDK 签名格式。本地构建首次在 `.cache/plugins/bundled-development.pem` 创建开发密钥。测试随附插件独立升级时，使用同一密钥签署更高版本并从页面导入。也可通过 Gradle 参数 `-PopenRewindPluginKey=/path/to/key.pem` 指定插件密钥。此密钥独立于 APK 签名。

回听与原版倒带、旧开发包 `com.kuss.rewind.dev` 可并存。旧应用的本地歌单、设置和登录状态保存在各自的私有目录，首次安装回听时需重新登录。

回听版本间覆盖安装须使用相同的应用 ID 和签名，并检查 `versionCode`。更换开发机器时应保留原签名密钥。验收约束见[数据保护与升级](architecture.md#数据保护与升级)。

SDK/JDK 本机路径、私钥、凭据、缓存和构建输出不提交。仓库也不保存 APK/AAB、发布元数据、提取转换工具或临时验证材料，忽略规则见 [.gitignore](../.gitignore)。

## 检查与验收

- 业务逻辑或界面状态改动先跑对应测试，例如 `pnpm test --runInBand src/player/PlayerController.test.ts`。提交前用 `pnpm check` 跑完整检查。
- 修改 Metro、Babel 或资源导入后，用 `pnpm bundle:android` 检查打包。原生依赖或构建配置变更还需构建并启动 Android 应用。
- 涉及账号、系统媒体操作或数据升级时，用相应账号、设备或旧数据复测。已有缺口见[问题与续测](tasks.md)。
- 纯文档改动核对事实、命令、链接和 diff。仓库 Markdown 使用现有 Oxfmt 检查覆盖范围内的格式，例如 `pnpm exec oxfmt README.md docs --check`。网站 MDX 用[网站生产构建](#用户网站)验证。

[CI 工作流](../.github/workflows/check.yml)在 push 和 PR 中执行 `pnpm check`，覆盖静态检查、插件 SDK 的 Node 测试及应用的 Jest 回归。Android 仪器测试和网站生产构建单独运行。各项检查以 [package.json](../package.json) 中的命令为准。

Lint 规则、全局变量与豁免范围见 [.oxlintrc.json](../.oxlintrc.json)。TypeScript 文件中交给类型系统负责的规则在该配置中关闭，修改规则时需结合两套类型检查判断覆盖范围。

格式设置与忽略范围见 [.oxfmtrc.json](../.oxfmtrc.json)。编辑器可通过 Oxc 扩展接入同一套 lint 与格式配置。

Babel 同步加载 ESM 配置依赖 Node 的 `require(esm)`。配置入口见 [babel.config.js](../babel.config.js) 与 [metro.config.js](../metro.config.js)。

[应用配置](../tsconfig.json)与[测试配置](../tsconfig.test.json)分开检查，避免应用依赖 Jest 或 Node 全局类型。TypeScript 负责检查，Metro/Babel 负责打包。第三方缺失类型的声明与兼容边界需对应实际版本接口，不能用无类型模块声明绕过检查。

测试入口与发现范围见 [jest.config.js](../jest.config.js)。`pnpm test` 通过 Node VM Modules 执行 ESM，Babel 根据调用方保留模块语法；Node 仍会打印实验性 VM Modules 提示。ESM mock 使用 `jest.unstable_mockModule` 后动态导入，隔离使用异步模块隔离，不能照搬 CJS 的 require/mock 提升时序。可参考[命令通道回归](../src/player/commands.test.ts)与[播放器渲染回归](../src/player/VideoPlayer.test.tsx)。测试位于对应源码旁。

单独 Metro 包写入 `.cache/metro/`；常规 Android 构建由 Gradle 插件管理打包，无需预先执行 `pnpm bundle:android`。

内存迁移后端、网络与原生 mock、直接调用组件方法的状态测试，都不能替代 SQLite、文件写入、React 渲染或设备验收。

设备验收分别记录构建、启动与业务结果，按[贡献指南](../CONTRIBUTING.md#文档维护)归档。

## 环境与配置来源

### Android 应用

准备 Node.js、pnpm、JDK 17 和 Android SDK。首次构建原生音源运行库还需通过 SDK 安装 NDK 和 CMake，并联网获取 [CMake 配置](../android/app/src/main/jni/CMakeLists.txt)固定的 QuickJS 源码。

| 内容                                                 | 事实来源                                                                                                                                  |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Node 范围、pnpm、JS 依赖与命令                       | [package.json](../package.json)；依赖解析见 [pnpm-lock.yaml](../pnpm-lock.yaml)，安装策略见 [pnpm-workspace.yaml](../pnpm-workspace.yaml) |
| Android SDK、Build Tools、NDK、Kotlin 与最低设备 API | [android/build.gradle](../android/build.gradle)；依赖模块也可能要求额外 Build Tools                                                       |
| Gradle Wrapper                                       | [Wrapper 配置](../android/gradle/wrapper/gradle-wrapper.properties)                                                                       |
| AGP 与 Gradle 插件的 JDK 要求                        | 固定版本的 `@react-native/gradle-plugin`，安装后可查其 `gradle/libs.versions.toml` 与构建文件                                             |
| ABI、新架构、Hermes 与 Gradle 参数                   | [android/gradle.properties](../android/gradle.properties)                                                                                 |
| 应用标识、版本、构建类型与签名                       | [android/app/build.gradle](../android/app/build.gradle)；JS 注册名见 [index.js](../index.js)                                              |
| 权限声明与运行时申请                                 | [AndroidManifest.xml](../android/app/src/main/AndroidManifest.xml)、[权限入口](../src/native/permissions.ts)                              |

设置 `JAVA_HOME` 指向所需 JDK，优先用 `ANDROID_HOME` 指向本机 SDK，并将 SDK 的 `platform-tools` 加入 `PATH`。使用 `ANDROID_SDK_ROOT` 时也须保证 `adb` 在 `PATH` 中，因为 React Native CLI 通过 `ANDROID_HOME` 或 `PATH` 定位它。Gradle 还支持本地 `android/local.properties`，该文件保持忽略，不提交机器路径。

依赖使用精确版本，框架升级按对应官方模板核对兼容性。pnpm 使用严格依赖布局，根开发依赖中的 Gradle 插件、Codegen 和 Hermes 编译器供构建工具定位。Kotlin 需满足原生依赖的编译器要求，AsyncStorage 的 KSP 匹配逻辑由依赖管理。

Apple Silicon 使用 ARM64 模拟器，Intel Mac 与 Windows x64 使用 x86_64 模拟器。单一设备构建可向 `pnpm android:build` 追加 `-PreactNativeArchitectures=arm64-v8a` 或 `-PreactNativeArchitectures=x86_64`；默认 ABI 查 Gradle 参数。

## 用户网站

站点的 [package.json](../website/package.json) 和 [锁文件](../website/pnpm-lock.yaml) 独立管理依赖。在仓库根目录执行以下命令启动本地预览。

```sh
cd website
pnpm install --frozen-lockfile
pnpm dev
```

访问终端显示的本地地址。用 `pnpm build` 检查生产构建并生成静态站点 `website/out/`。新增页面时同步更新 [页面导航](../website/pages/_meta.json)。

网站改动合入 `main` 后，由[组织主页仓库的发布工作流](https://github.com/open-rewind/open-rewind.github.io/actions/workflows/pages.yml)定时检查并发布，也可在该工作流页面手动触发。线上版本见[已部署的网站提交](https://open-rewind.github.io/website-revision.txt)。
