# 开发与构建

## Android 应用

从 `android` 分支开发。按 [package.json](../package.json) 准备 Node.js 和 pnpm，安装 JDK 17、Android SDK、NDK 和 CMake。版本见 [Android 构建配置](../android/build.gradle)和[原生构建配置](../android/app/src/main/jni/CMakeLists.txt)。设置 `JAVA_HOME`、`ANDROID_HOME`，将 SDK 的 `platform-tools` 加入 `PATH`。

按 [README](../README.md#快速开始) 启动 Metro 并运行 Debug。以下命令在仓库根目录执行。

```sh
node scripts/android.mjs :app:assembleDebug
node scripts/android.mjs :app:installDebug
adb reverse tcp:8081 tcp:8081
```

`:app` 指定宿主应用。手动安装 Debug 时使用端口转发连接 Metro。多设备用 `adb -s SERIAL` 选择目标。构建单一 ABI 可追加 `-PreactNativeArchitectures=arm64-v8a` 或 `-PreactNativeArchitectures=x86_64`。

## 独立构建

```sh
pnpm android:build:standalone
pnpm android:install:standalone
```

`standalone` 由 React Native Gradle 插件打包 JS、图片和 Hermes 字节码，使用本机开发签名，供验证脱离 Metro 运行。APK 输出在 `android/app/build/outputs/apk/standalone/`。当前 `release` 未配置发布签名，`standalone` 也不作为正式发布包。

## 完整 Cordis 插件

插件入口声明 `manifest`（`id`、`name`、`version`、`apiVersion: 1`），并导出 `apply(ctx, config)`。可同时导出 `inject` 和符合 Standard Schema 的 `Config`。插件在 Hermes 中执行，共享 React、React Native 和 Cordis 实例。完整插件属于受信任代码，可以访问应用的 JS 与原生能力。

[公共 SDK](../packages/core/index.ts)定义 UI、插件管理与存储接口，[音乐接口](../packages/music/index.ts)定义曲目、音源、队列与播放后端。`@openrewind/core` 和 `@openrewind/music` 当前是仓库内 workspace 包；本地开发先在仓库根目录执行 `pnpm install --frozen-lockfile`。

[独立音源示例](../packages/plugin-sdk/fixtures/runtime-ui/fixture.tsx)涵盖服务注册、歌单读取、资源解析和页面。按[架构约束](architecture.md)管理依赖与停止时的资源释放。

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

Android `preBuild` 根据 [composition.json](../plugins/composition.json) 构建随附插件。首个版本发布前，随附插件的清单版本固定为 `1.0.0`。首次启动安装本地音乐、网易云音乐和 QQ 音乐。Apple Music 和 MIDI 后端可在「插件管理」的「音源」和「播放后端」两栏分别从「内置插件」安装。Metro 加载宿主代码。调试插件改动时，重新构建并覆盖安装 APK，或手动安装同签名的 `.orp`。

Debug 和 standalone 构建使用随附包内容摘要识别变更。覆盖安装后首次读取插件列表时，宿主刷新已安装、签名相同且随附内容发生变化的插件，保留配置和启停状态。已卸载的插件保持卸载。要用当前 APK 随附包覆盖独立安装的同签名代码，可从「内置插件」点「重新安装」。「恢复默认组合」会补齐缺少的默认插件并启用已有项。[原生安装存储](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPackagesStore.kt)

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

## 覆盖安装与签名

APK 内的插件和独立 `.orp` 包共用签名格式。本地构建首次在 `.cache/plugins/bundled-development.pem` 创建开发密钥。测试随附插件独立升级时，使用同一密钥签署新版本；也可通过 Gradle 参数 `-PopenRewindPluginKey=/path/to/key.pem` 指定插件密钥。此密钥独立于 APK 签名。

相同插件标识的更新包须使用原签名密钥，更新保留配置和启停状态。安装校验与原子替换由 [PluginPackagesStore](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPackagesStore.kt)负责。普通卸载移除安装记录，插件存储保留业务数据。

回听与原版倒带、旧开发包 `com.kuss.rewind.dev` 可并存。回听自身的覆盖安装须保持应用 ID 和签名一致，并核对 `versionCode`。项目处于首个稳定版前，当前组合不迁移旧音源包、旧页面扩展和旧业务数据。

SDK/JDK 本机路径、私钥、凭据、缓存和构建输出不提交。仓库不保存 APK/AAB、发布元数据、提取转换工具或临时验证材料，忽略规则见 [.gitignore](../.gitignore)。

## 检查与验收

- [CI](../.github/workflows/check.yml) 在推送到 `android` 和向该分支提交 PR 时运行 `pnpm check`，覆盖 lint、格式、类型、SDK 测试和 Jest 回归。
- 修改打包或资源导入时运行 `pnpm bundle:android`。修改原生桥、构建配置或插件分发时，构建并启动应用，核对受影响的设备行为。
- 文档改动核对命令和链接，用 `pnpm exec oxfmt README.md docs --check` 检查格式。网站改动运行生产构建。

### 原生引擎与仪器测试

用 `node scripts/android.mjs :app:testStandaloneUnitTest` 运行本地 JVM 测试。验证 Apple Music 时，在已登录并可播放整曲的 Android 客户端上测试中英文搜索、歌曲链接、暂停恢复和后台定位。将 Apple Music 与设备文件交替加入队列，检查曲终、单曲循环、快速切歌及停用音源后是否仍有声音。客户端版本和系统后台限制都可能影响媒体服务响应。

在仓库根目录运行以下命令，为 ARM64 设备构建宿主、Android 仪器测试及独立 MIDI 引擎 APK。

```sh
node scripts/android.mjs :app:assembleStandalone :app:assembleStandaloneAndroidTest :midi-engine:assembleDebug -PreactNativeArchitectures=arm64-v8a
```

安装宿主和对应的测试 APK 后，可运行当前仪器测试。多个设备连接时用 `adb -s SERIAL` 明确选择模拟器。

```sh
adb -s SERIAL shell am instrument -w io.github.openrewind.test/androidx.test.runner.AndroidJUnitRunner
```

安装独立 MIDI 引擎 APK 后，在「插件管理 → 播放后端 → 内置插件」安装「独立 MIDI 播放后端」，再从「音源与设置 → 设备文件」点播设备上的 MIDI 文件。该插件默认连接 `io.github.openrewind.midiengine` 中的 `MidiService`，处理 `media.midi`，默认 Media3 后端处理 `media.uri`。

用 `adb shell dumpsys media_session` 检查会话、播放进度和系统控制。切换普通音频与 MIDI 时核对 URI 授权及旧会话释放。账号写入、后台播放和真实听音需要在相应环境验证。

## 用户网站

在 `website/` 执行 `pnpm install --frozen-lockfile`。用 `pnpm dev` 预览，`pnpm build` 生成静态站点 `out/`。新增页面时更新[导航](../website/pages/_meta.json)。

推送网站、第三方声明或许可文本到 `android` 后，[构建工作流](../.github/workflows/website.yml)生成 `website` 静态产物。[发布工作流](https://github.com/open-rewind/open-rewind.github.io/actions/workflows/pages.yml)每小时第 17 分检查最新成功构建。需要立即发布时，等构建成功后在发布页面选择 **Run workflow**。线上版本见[网站构建编号](https://open-rewind.github.io/website-revision.txt)。
