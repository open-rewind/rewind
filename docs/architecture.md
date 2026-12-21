# 架构约束

回听由 Android 宿主、Cordis 插件和原生媒体服务组成。构建、打包与伴生应用接入见[开发指南](development.md)。

## 宿主与插件

宿主管理导航、播放队列、资料库和服务注册。音源负责账号授权、目录查询、平台写入和播放资源解析。播放后端解释资源并执行播放。[随附插件](../plugins/composition.json)包括预装的本地音乐、网易云音乐、QQ 音乐，以及可选的 Apple Music 音源和 MIDI 后端。

插件与宿主共享 Hermes、React、React Native 和 Cordis 实例，能够调用应用的 JS 和原生能力。插件签名验证包完整性和更新身份，无法隔离不受信任的代码。

完整插件导出 `manifest` 和 `apply(ctx, config)`。必需服务由 `inject` 声明，服务消失时 Cordis 撤回消费者作用域，恢复后重新启动。可选能力通过 `ctx.inject()` 建立子作用域。[运行时](../src/runtime/PluginRuntime.ts)串行处理启停、配置变更与代码替换，等待旧作用域退出后再启动新实例。

## 资源与导航

模块顶层用于声明。服务、订阅、页面、计时器和请求在作用域内创建并登记清理函数。服务方法通过调用方的 `this.ctx.effect()` 登记资源。存储等有固定归属的服务捕获创建时的上下文。

清理函数须返回可等待的异步操作，按依赖顺序释放资源。取消请求后丢弃迟到结果。停用插件会撤回运行时资源，已完成的磁盘写入和平台操作仍然生效。

页面 ID 在插件内唯一，宿主为每次导航分配实例键。撤回页面时先更新注册表、移除全部导航实例，再等待 [PluginView](../packages/core/view.tsx) 确认卸载。网络、存储和原生资源的异步清理由 Cordis 作用域负责。

## 播放归属与生命周期

- 曲目由 `sourceId` 和 `trackId` 共同标识。搜索可以合并同一录音的展示，点播、收藏和下载须保留具体来源。各音源独立处理分页、失败和取消。
- 宿主为每个队列位置分配独立的 `entryId`，允许重复曲目。插播优先于集合曲目，重排限定在各段内。随机顺序与集合原始顺序分开维护。界面、自动切歌和系统媒体指令共用播放服务。
- 协调器检查所属音源，优先读取应用离线副本。在线播放时重新解析资源，按当前网络和偏好传入音质。后端按 ID 排序，首个支持资源 `kind` 的后端创建会话。缺少服务或执行失败时向调用方报告错误。
- 切歌、准备期间暂停或撤回提供者时，取消旧请求并使结果失效。旧会话解除订阅并释放后才能准备下一项。释放失败时停止切换并报告错误。迟到的准备结果也须释放。
- 原生服务管理当前媒体项、音频焦点和系统会话。[播放桥](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPlaybackModule.kt)按会话 ID 隔离事件。默认 Media3 后端处理 `media.uri`，MIDI 后端将 `media.midi` 交给独立引擎。伴生应用的本地媒体和封面读权在会话结束时撤回，详见[伴生 APK 播放协议](development.md#伴生-apk-播放协议)。
- 实际播放后才写入最近播放。启用启动恢复时，仅在空队列中恢复播放顺序、模式和位置，重新解析当前曲目并保持暂停。应用退出时由所属插件与原生模块释放资源。

### 歌词时间轴

音源以 [LyricRow](../packages/music/index.ts) 交付整行文本。行起点 `total` 沿用秒，字词起止和行结束时间使用相对曲目起点的毫秒数。字词按起点升序排列，拼接后保留原文的空格和标点。译文和背景人声可有独立时间轴。无字词时按行同步，说明行不参与跳转。

插件可从 `@openrewind/music` 导入 [parseTimedLyrics](../packages/music/lyrics.ts) 解析带时间标记的歌词文本。设备文件先由本地音源按媒体 ID 读取。用户手动查找或开启自动匹配后，宿主才会用设备曲目信息查询在线音源。[LRCLIB](../src/host/cross-source/lrclib.ts) 由用户单独点选，查询随切歌取消。

[词幕输出](../src/host/rewind-player/player/lyricon.ts) 默认关闭。启用后按队列项核对播放快照，曲目或歌词变更时更新歌曲，进度跟随播放服务。原生桥用 Android `PlaybackState` 传递位置、时间戳和速度，供词幕服务推算后台进度。关闭输出、停止播放或卸载播放器时释放连接。

### Apple Music

[音源插件](../plugins/apple-music/index.ts)通过 [MediaBrowser](../android/app/src/main/kotlin/io/github/openrewind/applemusic/AppleMusicModule.kt) 查询已安装的 Apple Music 客户端。每次搜索使用独立连接，读取首批结果后释放。曲目 ID 全程使用字符串。分享链接按 ID 匹配，专辑链接中的 `i` 指定歌曲，缺少歌名时通过 `music.apple.com` 的歌曲地址跳转获取搜索词。

客户端收到曲目 ID 后可能立即播放。[播放后端](../plugins/apple-music/backend.ts)准备 `media.apple-music` 时先记录位置，收到播放指令后才点播。[原生会话](../android/app/src/main/kotlin/io/github/openrewind/applemusic/ApplePlayback.kt)等目标 ID 与播放状态同时匹配，再同步进度。客户端可能自行扩展队列。检测到自动续播时，回听暂停客户端并向协调器报告曲终。释放连接时保留客户端队列。

## 安装与数据保护

[安装存储](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPackagesStore.kt)校验格式、清单、接口版本、大小和签名。同一插件 ID 更新须使用原公钥。安装记录原子替换后才执行模块求值、配置校验和激活。激活失败会显示错误，安装记录不会自动回滚。

插件存储按命名空间划分。停用或卸载插件保留业务数据和其他模块持有的曲目引用。首个稳定版前，接口和数据格式可能发生破坏性变化，旧开发协议的安装记录、配置和数据不迁入 v1。

[设备歌单](../src/host/playlists/index.ts)由宿主管理，按曲目标识去重。编辑串行执行，写入成功后发布新快照，失败时保留旧快照。歌单保存后若加入资料库失败，应明确告知歌单已保存并允许重试。

平台写入前校验当前账号、曲目来源和目标权限，确认成功后再更新状态。停用音源时等待已开始的写入结束，拒绝排队中的写入。
