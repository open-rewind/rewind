# 开发与构建

## 日常开发

首次运行见 [README 的快速开始](../README.md#快速开始)。

Debug 使用 Metro。宿主入口位于 [src/runtime/Root.tsx](../src/runtime/Root.tsx)，默认插件由 [composition.json](../plugins/composition.json)组合。仓库包含宿主和独立 MIDI 引擎两个 Android 应用。单独构建或安装宿主时，在仓库根目录指定 `:app`。Windows 和 macOS 共用同一 [Android 脚本](../scripts/android.mjs)。

```sh
node scripts/android.mjs :app:assembleDebug
node scripts/android.mjs :app:installDebug
```

单独通过 Gradle 安装 Debug 到 USB 真机时，还需将设备端口转发到 Metro。使用默认端口时执行 `adb reverse tcp:8081 tcp:8081`。连接多台设备时，先用 `adb devices` 查看序列号，再执行 `adb -s SERIAL reverse tcp:8081 tcp:8081`，将 `SERIAL` 换成目标设备序列号。`pnpm android` 会尝试自动配置转发。

## 独立构建

```sh
pnpm android:build:standalone
pnpm android:install:standalone
```

`standalone` 由 React Native Gradle 插件打包 JS、图片和 Hermes 字节码，使用本机开发签名，供验证脱离 Metro 运行。APK 输出在 `android/app/build/outputs/apk/standalone/`。当前 `release` 未配置发布签名，`standalone` 也不作为正式发布包。

Wrapper 的换行规则见 [.gitattributes](../.gitattributes)。`gradlew` 在 Git 中保留可执行权限。

## 完整 Cordis 插件

插件入口声明 `manifest`（`id`、`name`、`version`、`apiVersion: 1`），并导出 `apply(ctx, config)`。可同时导出 `inject` 和符合 Standard Schema 的 `Config`。插件在 Hermes 中执行，共享 React、React Native 和 Cordis 实例。完整插件属于受信任代码，可以访问应用的 JS 与原生能力。

[公共 SDK](../packages/core/index.ts)定义 UI、插件管理与存储接口，[音乐接口](../packages/music/index.ts)定义曲目、音源、队列与播放后端。`@openrewind/core` 和 `@openrewind/music` 当前是仓库内 workspace 包；本地开发先在仓库根目录执行 `pnpm install --frozen-lockfile`。

音源插件向 `ctx.sources` 注册 `MusicSource`，实现 `search` 与 `resolve` 即可参与搜索和播放。曲目引用使用音源 ID 和音源内曲目 ID，播放地址在 `resolve` 中获取。搜索可返回下一页游标。提供 `playlists` 时，宿主在资料库呈现该音源的歌单。提供 `lyrics` 时，播放器可读取对应曲目歌词。请求使用传入的 `AbortSignal`，插件停用时宿主会取消仍在执行的音源调用。

音源处理 `search` 时，若 `requestPermission` 为 `false`，应跳过尚未授权的数据，避免在聚合搜索和跨源匹配时触发系统权限弹窗。用户主动打开设备曲库或指定设备来源时可以申请读取权限。[本地音源](../plugins/local/index.ts)

音源可通过 `entities` 声明参与统一搜索的实体类型。每条结果返回来源内标识、展示字段和已注册的详情页。支持歌曲分享链接时，实现 `resolveLink`，识别链接后返回确切的 `Track`。不识别的链接返回 `undefined`，识别后无法读取歌曲时报告具体错误。[实体接口](../packages/music/entities.ts) · [音源接口](../packages/music/index.ts)

支持按档位取流的音源声明 `supportsQuality: true`。宿主根据无线局域网、移动数据和下载偏好向 `resolve` 传入 `quality`，可取 `standard` 或 `high`。三项偏好均默认为标准音质。[音质选择](../src/host/shared/rewind-ui/settings/audioQuality.ts) · [网易云音源](../plugins/netease/index.ts) · [QQ 音源](../plugins/qqmusic/index.ts)

[独立音源验收示例](../packages/plugin-sdk/fixtures/runtime-ui/fixture.tsx)实现注册、歌单读取、媒体资源解析和 React Native 页面。构建任务在仓库外的临时目录打包该示例，用 Android 仪器测试核对宿主接入。

账号音源在 `ctx.catalogAccounts` 注册 `MusicAccount`。账号和音源的 `id` 相同，`page` 指向已注册的认证页面。通过 `ctx.pages.register({id: 'login', …})` 注册页面时，这里传 `ctx.pluginId + '/login'`。登录快照中的 `loginProfile.userId` 标识当前账号，昵称可选。切换登录状态时替换快照并通知订阅者，宿主据此更新账号入口和需要登录的栏目。认证凭据保存在音源内。[账号接口](../packages/music/index.ts)

歌单接口以 `list` 和 `tracks` 提供浏览。`create`、`add` 和 `remove` 分别声明创建、加歌和移除能力。标记为 `writable: true` 的歌单出现在同源歌曲的选择列表中。音源须校验每首曲目的 `sourceId` 和当前账号对该歌单的写入权限。[歌单接口](../packages/music/index.ts)

音源通过 `savedCollections` 分页提供账号收藏的艺人和专辑，条目可以指定详情页，或通过 `entityTracks` 在宿主曲目页打开。设备音源按 MediaStore 稳定标识实现歌手和专辑曲目查询。[收藏接口](../packages/music/collections.ts) · [本地音源](../plugins/local/index.ts)

账号喜爱通过 `accountId` 绑定当前授权身份，`list` 分页返回喜爱歌曲。支持平台写入时声明 `set` 并核对写入结果。评论通过 `comments.list` 返回评论和续页游标，支持发送时再实现 `post`。[账号喜爱](../packages/music/favorites.ts) · [评论](../packages/music/comments.ts)

音源可通过 `ctx.discovery.register()` 注册语义栏目。栏目使用 `slot` 声明每日推荐、排行榜、热门内容、关注新作、电台或浏览分类。列表通过 `load(signal)` 返回卡片，请求使用传入的信号。可直接播放的歌单卡片提供 `playlistId`，对应音源的 `playlists.tracks()` 负责加载曲目。点卡片仍调用 `open()`。专属工具使用同一注册表并声明 `icon`。需要本人授权时声明 `requiresAccount` 并使用与账号相同的来源 ID，未授权用户点专属工具时会进入登录页。[栏目接口](../packages/music/discovery.ts) · [网易云实现](../plugins/netease/ui/discovery.ts)

### 编写和打包

在仓库根目录创建临时目录，将以下示例保存为 `.cache/plugins/hello.tsx`。

```sh
mkdir -p .cache/plugins
```

```tsx
import type {Context} from '@openrewind/core';
import {Text} from 'react-native';

export const manifest = {
  id: 'example.hello',
  name: '示例页面',
  version: '1.0.0',
  apiVersion: 1,
} as const;
export const name = 'hello';
export const inject = ['pages'];

export function apply(ctx: Context) {
  ctx.pages.register({
    id: 'hello',
    title: '示例',
    component: () => <Text>示例页面</Text>,
  });
}
```

首次创建开发密钥；后续构建保留并复用它。密钥文件已存在时，生成命令会拒绝覆盖。

```sh
node packages/plugin-sdk/development-key.mjs .cache/plugins/test.pem
node packages/plugin-sdk/pack-plugin.mjs .cache/plugins/hello.tsx .cache/plugins/hello.orp .cache/plugins/test.pem
```

把 `hello.orp` 放入设备，从首页右上角进入「音源与设置 → 插件管理」，点「安装插件」选择该文件。在「社区扩展」下打开「示例」。停用插件会撤回入口和已打开的页面。独立发布新版本时使用原密钥重新打包和安装。

[打包器](../packages/plugin-sdk/pack-plugin.mjs)处理 TS/TSX、纯 JS 依赖与图片导入，图片转换为 data URI。可外置的共享模块以其 `sharedModules` 列表为准。新增原生模块须提供 Android 实现并纳入应用构建，JS 插件包不能自行加载未编译的原生代码。

### 默认组合与调试

Android `preBuild` 根据 [composition.json](../plugins/composition.json)构建三个官方音源和 MIDI 后端。首个版本发布前，四个随附插件的清单版本固定为 `1.0.0`。三个音源在首次启动时安装，MIDI 后端可从「插件管理 → 播放后端 → 内置插件」安装。Metro 加载宿主代码。调试插件改动时，重新构建并覆盖安装 APK，或手动安装同签名的 `.orp`。

Debug 和 standalone 构建使用随附包内容摘要识别变更。覆盖安装后首次读取插件列表时，宿主刷新已安装、签名相同且随附内容发生变化的插件，保留配置和启停状态。已卸载的插件保持卸载。要用当前 APK 随附包覆盖独立安装的同签名代码，可从「内置插件」点「重新安装」。「恢复默认组合」会补齐缺少的默认插件并启用已有项。[原生安装存储](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPackagesStore.kt)

插件协议从 v1 开始。开发期旧协议的安装记录、配置和插件数据不迁入 v1。覆盖安装时，应用初始化 v1 的预装组合。

在「音源与设置 → 插件管理」找到插件，点「管理」编辑 JSON 对象。字段由插件的 `Config` 校验。服务的必需依赖用 `inject` 声明，可选能力用 `ctx.inject()` 挂载子作用域。注册和资源释放要求见[架构约束](architecture.md)。

## 伴生 APK 播放协议

播放依赖特定 Android SDK 时，开发者可提供一个完整 Cordis 后端插件和一个独立 Android 应用。插件通过 `ctx.backends.register()`注册后端，将音源返回的资源交给伴生应用；伴生应用提供 Media3 `MediaSessionService`，用适配该 SDK 的 `Player`执行播放。宿主负责连接和控制会话，资源类型与内容由音源、后端及伴生应用共同约定。

公共类型 `AndroidPlaybackEndpoint`、`AndroidPlaybackMedia`和 `AndroidPlaybackBridge`定义在 [@openrewind/music](../packages/music/index.ts)。JS 插件通过 `NativeModules.RewindPlayback`访问播放桥。以下是这条桥的协议，第三方后端仍须实现 `PlaybackBackend`与 `PlaybackSession`的生命周期。

### 连接与媒体字段

`prepare(id, endpointJSON, mediaJSON)`的后两个参数分别为端点和媒体对象的 JSON 字符串。`id`是每次准备生成的唯一会话标识。原生桥同时维护一个活动会话；新的准备请求会关闭旧连接。目标播放器进入 Media3 `STATE_READY`后，Promise 返回快照 JSON，随后由播放协调器调用 `play(id)`开始播放。[桥实现](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPlaybackModule.kt)

端点包含 `packageName`和 `serviceName`，分别指定已安装 APK 的包名与 MediaSessionService 完整类名。媒体对象字段如下。

| 字段                  | 类型与含义                                                                        |
| --------------------- | --------------------------------------------------------------------------------- |
| `sourceId`、`trackId` | 必需字符串，组成稳定歌曲身份                                                      |
| `title`、`artists`    | 必需歌名与作者名称数组，映射为 Media3 展示元数据                                  |
| `album`、`artwork`    | 可选专辑名与封面 URI                                                              |
| `uri`                 | 可选媒体 URI，支持 `http`、`https`、`content`和 `file`                            |
| `resource`            | 可选 `{kind, payload}`对象，`kind`为非空字符串，`payload`必须存在且可 JSON 序列化 |

`uri`与 `resource`至少提供一个，也可以同时提供。歌曲身份写入 `MediaItem.mediaId`，格式为 `JSON.stringify([sourceId, trackId])`。实际媒体 URI 写入 `requestMetadata.mediaUri`；连接独立 APK 时，本地媒体和封面 URI 经会话读权映射，释放会话后撤回授权。

`resource`整体以 JSON 字符串写入 `MediaItem.requestMetadata.extras["openrewind.resource"]`，包含 `kind`和 `payload`。宿主不解析供应商资源内容。没有 `uri`时，不创建虚构地址，`requestMetadata.mediaUri`保持空值。伴生服务可在 `onAddMediaItems()`中读取资源，再按自己的契约校验和交给 SDK。[媒体项编码](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPlaybackMedia.kt)

```kotlin
val encoded = item.requestMetadata.extras?.getString("openrewind.resource")
val resource = encoded?.let { org.json.JSONObject(it) }
```

### 状态、控制与回收

伴生应用的 `Player`适配播放、暂停、定位和停止，并将 SDK 的准备、播放结束及错误转换为 Media3 状态。资源尚未就绪时不能提前报告 `STATE_READY`。默认 ExoPlayer 不会解释任意供应商资源，适配层须自行处理这种资源及 SDK 会话。

| JS 桥方法                              | 返回与作用                                     |
| -------------------------------------- | ---------------------------------------------- |
| `prepare(id, endpointJSON, mediaJSON)` | `Promise<string>`，准备成功后的快照 JSON       |
| `play(id)`、`pause(id)`                | `Promise<void>`，控制指定会话                  |
| `seek(id, positionMs)`                 | `Promise<void>`，定位到非负毫秒值              |
| `snapshot(id)`                         | `Promise<string>`，读取当前快照 JSON           |
| `release(id)`                          | `Promise<void>`，关闭匹配的会话并撤回 URI 读权 |

快照结构对应 `SessionSnapshot`，包含 `status`、`positionMs`，以及可选的 `durationMs`和 `error`。状态变化经 React Native `DeviceEventEmitter`的 `rewind.playback`事件发送，事件包含 `sessionId`、`type: "state"`及快照 JSON 字符串 `snapshot`。后端必须按会话标识过滤事件，并在释放时移除订阅。

连接提示 `openrewind.sessionId`用于识别当前会话。伴生服务须区分当前控制器与旧控制器，旧连接迟到的断开事件不能停止新会话。会话结束时，服务负责停止对应 SDK 播放并释放其资源；插件取消准备或停止作用域时，须调用并等待 `release(id)`。

系统上下首通过 `SessionCommand("io.github.openrewind.nextTrack", ...)`或 `SessionCommand("io.github.openrewind.previousTrack", ...)`发送给当前宿主控制器。播放桥转为 `rewind.playback`事件，包含 `type: "command"`及 `command: "nextTrack"`或 `"previousTrack"`。后端将其交给 `ctx.playback.next()`或 `previous()`，保持业务队列归 JS 管理。服务声明和控制器生命周期可参考[独立 MIDI 服务](../plugins/midi-engine/android/src/main/java/io/github/openrewind/midiengine/MidiService.kt)及其 [AndroidManifest](../plugins/midi-engine/android/src/main/AndroidManifest.xml)，JS 会话封装可参考 [Media3 后端](../src/host/media-engine/index.ts)。

现有 Media3 和 MIDI 后端仍接收 `payload.uri`，自定义 SDK 资源需要相应后端与伴生 `Player`实现。此协议供开发者适配原生播放能力；Apple Music 的 SDK 接入、账号授权与 DRM 播放尚未实现。

## 原生引擎验收

宿主共享 React Navigation、原生堆栈、WebView、视频、图片选择、文件传输等已编译模块，完整列表见[模块表](../src/runtime/nativeModules.ts)。独立插件可打入其他纯 JS 依赖。打包器处理 `.js` 中的 JSX，并降级 Hermes 动态加载不支持的异步生成器和块级循环绑定；共享模块保留 ESM 默认导出语义。图片资源打包为 data URI 字符串，React Native 图片使用 `source={{uri: image}}`。

官方媒体内核通过 `RewindAudioControls` 提供系统音量、均衡器、缓存、音频焦点和通知控制设置。默认缓存为 200 MiB，配置保存在 `openrewind.media-engine`。伴生 APK 的对应设置由其自身实现。[通用桥](../android/app/src/main/kotlin/io/github/openrewind/RewindAudioControlsModule.kt) · [原生能力回归](../android/app/src/androidTest/java/io/github/openrewind/NativeCapabilitiesTest.kt)

在仓库根目录运行以下命令，为 ARM64 设备构建宿主、Android 仪器测试及独立 MIDI 引擎 APK。

```sh
node scripts/android.mjs :app:assembleStandalone :app:assembleStandaloneAndroidTest :midi-engine:assembleDebug -PreactNativeArchitectures=arm64-v8a
```

安装宿主和对应的测试 APK 后，可运行当前仪器测试。多个设备连接时用 `adb -s SERIAL` 明确选择模拟器。

```sh
adb -s SERIAL shell am instrument -w io.github.openrewind.test/androidx.test.runner.AndroidJUnitRunner
```

`CompletePluginRuntimeTest` 经真实页面安装独立签名包，覆盖 Hooks、图片、启停、卸载和布局恢复。包存储、会话控制权、URI 授权与无 URL 资源传输分别有原生回归。MediaStore 用例要求 API 29。用 `-e class 完整类名` 可单独选择用例。播放验收从「资料库 → 全部来源 → 设备文件」点播曲目，用 `adb shell dumpsys media_session` 核对活动服务和进度，并检查暂停、切歌、后台播放与后端停用后的会话释放。

安装独立 MIDI 引擎 APK 后，在「插件管理 → 播放后端 → 内置插件」安装「独立 MIDI 播放后端」，再从「音源与设置 → 设备文件」点播设备上的 MIDI 文件。该插件默认连接 `io.github.openrewind.midiengine` 中的 `MidiService`，处理 `media.midi`，默认 Media3 后端处理 `media.uri`。

两种实现经同一[播放桥](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPlaybackModule.kt)连接。验收应覆盖普通音频与 MIDI 的混合队列、URI 授权、引擎进程退出、锁屏指令及跨后端切换。API 36 可用 `adb shell cmd media_session dispatch next` 检查系统下一首指令。

旧入口的在线参数、签名授权流程和设备结果保留在[历史验收](validation-history.md#2026-11-21--官方插件与独立-midi-引擎)。当前组合的待测项见[问题与续测](tasks.md)。

## 覆盖安装与签名

APK 内的插件和独立 `.orp` 包共用签名格式。本地构建首次在 `.cache/plugins/bundled-development.pem` 创建开发密钥。测试随附插件独立升级时，使用同一密钥签署新版本；也可通过 Gradle 参数 `-PopenRewindPluginKey=/path/to/key.pem` 指定插件密钥。此密钥独立于 APK 签名。

相同插件标识的更新包须使用原签名密钥，更新保留配置和启停状态。安装校验与原子替换由 [PluginPackagesStore](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPackagesStore.kt)负责。普通卸载移除安装记录，插件存储保留业务数据。

回听与原版倒带、旧开发包 `com.kuss.rewind.dev` 可并存。回听自身的覆盖安装须保持应用 ID 和签名一致，并核对 `versionCode`。项目处于首个稳定版前，当前组合不迁移旧音源包、旧页面扩展和旧业务数据。

SDK/JDK 本机路径、私钥、凭据、缓存和构建输出不提交。仓库不保存 APK/AAB、发布元数据、提取转换工具或临时验证材料，忽略规则见 [.gitignore](../.gitignore)。

## 检查与验收

- 修改插件生命周期和组合，先运行 `pnpm test --runInBand src/runtime/PluginRuntime.test.ts src/runtime/ui.test.tsx`；修改音乐服务运行 `pnpm test --runInBand src/runtime/music.test.ts`。提交前用 `pnpm check` 跑完整检查。
- 修改打包器运行 `node --test packages/plugin-sdk/pack-plugin.test.mjs`。修改 Metro、Babel 或资源导入后，用 `pnpm bundle:android` 检查宿主打包。插件包由 Android 构建任务独立打包。
- 修改原生桥、构建配置或插件分发后，构建并启动 Android 应用。涉及账号和系统媒体操作时，用相应账号和设备复测。
- 纯文档改动核对事实、命令、链接和 diff。Markdown 用 `pnpm exec oxfmt README.md docs --check` 检查格式，网站 MDX 用[网站生产构建](#用户网站)验证。

[CI 工作流](../.github/workflows/check.yml)在 push 和 PR 中执行 `pnpm check`，覆盖静态检查、插件 SDK 的 Node 测试和 Jest 回归。Android 仪器测试与网站生产构建独立运行。各项命令以 [package.json](../package.json)为准。

Lint 规则见 [.oxlintrc.json](../.oxlintrc.json)，格式设置见 [.oxfmtrc.json](../.oxfmtrc.json)。Babel 同步加载 ESM 配置依赖 Node 的 `require(esm)`。配置入口见 [babel.config.js](../babel.config.js)与 [metro.config.js](../metro.config.js)。

[应用配置](../tsconfig.json)与[测试配置](../tsconfig.test.json)分开检查。TypeScript 负责类型检查，Metro/Babel 打包宿主，插件打包器处理独立插件模块。第三方缺失类型须对应实际版本接口，不能用无类型模块声明绕过检查。

[Jest 配置](../jest.config.js)限定测试发现范围。测试通过 Node VM Modules 执行 ESM，mock 使用 `jest.unstable_mockModule` 后动态导入。实际 Cordis 与 React 的回归可参考 [ui.test.tsx](../src/runtime/ui.test.tsx)。

单独 Metro 包写入 `.cache/metro/`，常规 Android 构建由 Gradle 管理打包。内存存储、网络和原生 mock 不能替代设备上的安装、文件持久化和音频会话验证。设备验收须分别记录构建、启动及业务结果，按[贡献指南](../CONTRIBUTING.md#文档维护)归档。

## 环境与配置来源

### Android 应用

准备 Node.js、pnpm、JDK 17 和 Android SDK，包括构建所需的 NDK 与 CMake。应用和完整插件都在 Hermes 中运行。原生构建定义见 [CMakeLists.txt](../android/app/src/main/jni/CMakeLists.txt)。

| 内容                                | 事实来源                                                                                                                    |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Node、pnpm、JS 依赖与命令           | [package.json](../package.json)、[锁文件](../pnpm-lock.yaml)、[workspace 配置](../pnpm-workspace.yaml)                      |
| Android SDK、NDK、Kotlin 与最低 API | [android/build.gradle](../android/build.gradle)                                                                             |
| Gradle Wrapper                      | [gradle-wrapper.properties](../android/gradle/wrapper/gradle-wrapper.properties)                                            |
| AGP 与 JDK 要求                     | 固定版本的 `@react-native/gradle-plugin` 及其 `gradle/libs.versions.toml`                                                   |
| ABI、新架构与 Hermes                | [gradle.properties](../android/gradle.properties)                                                                           |
| 应用标识、版本与签名                | [app/build.gradle](../android/app/build.gradle)；JS 注册入口见 [index.js](../index.js)                                      |
| 系统权限和媒体服务                  | [AndroidManifest.xml](../android/app/src/main/AndroidManifest.xml)；本地媒体权限由[本地音源](../plugins/local/index.ts)申请 |

设置 `JAVA_HOME` 指向所需 JDK，用 `ANDROID_HOME` 指向本机 SDK，并将 `platform-tools` 加入 `PATH`。使用 `ANDROID_SDK_ROOT` 时也须保证 `adb` 在 `PATH` 中。Gradle 支持本机 `android/local.properties`，该文件保持忽略。

依赖使用精确版本，升级时对照官方模板核对兼容性。pnpm 使用严格依赖布局，根开发依赖中的 Gradle 插件、Codegen 与 Hermes 编译器供构建工具定位。Kotlin 和 AsyncStorage 的 KSP 要求按现有依赖配置核对。

Apple Silicon 使用 ARM64 模拟器，Intel Mac 和 Windows x64 使用 x86_64 模拟器。单一设备构建可向 `pnpm android:build` 追加 `-PreactNativeArchitectures=arm64-v8a` 或 `-PreactNativeArchitectures=x86_64`；默认 ABI 见 Gradle 参数。

## 用户网站

站点的 [package.json](../website/package.json)和[锁文件](../website/pnpm-lock.yaml)独立管理依赖。在仓库根目录执行以下命令启动预览。

```sh
cd website
pnpm install --frozen-lockfile
pnpm dev
```

访问终端显示的本地地址。`pnpm build` 检查生产构建并生成静态站点 `website/out/`。新增页面时同步更新[页面导航](../website/pages/_meta.json)。

网站改动合入 `main` 后，由[组织主页仓库的发布工作流](https://github.com/open-rewind/open-rewind.github.io/actions/workflows/pages.yml)定时检查并发布，也可在工作流页面手动触发。线上版本见[已部署的网站提交](https://open-rewind.github.io/website-revision.txt)。
