# 架构约束

回听 OpenRewind 是基于 Cordis 组合的 Android 音乐播放器。本文定义宿主、插件和原生能力之间的职责及生命周期约束。操作与构建步骤见[开发指南](development.md)，未完成的设备验证见[问题与续测](tasks.md)。

## 工程边界

宿主启动 React Native 和 Cordis，提供默认界面、音乐业务与扩展服务。各模块随应用构建，在装载插件包前启动。音源提供搜索、资源解析和平台页面，播放后端提供媒体会话。[宿主模块](../src/runtime/host.ts) · [启动与恢复](../src/runtime/Root.tsx) · [插件运行时](../src/runtime/PluginRuntime.ts)

| 层次         | 职责                                                      | 实现入口                                                                                                                                                                                                                       |
| ------------ | --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 宿主         | React Native 启动、共享模块、插件安装与生命周期、恢复界面 | [runtime](../src/runtime/)                                                                                                                                                                                                     |
| 公共接口     | 上下文、UI、存储、插件管理，以及音乐领域契约              | [core](../packages/core/index.ts)、[music](../packages/music/index.ts)                                                                                                                                                         |
| 宿主服务     | UI 注册、存储、音源及后端注册表                           | [ui](../src/host/ui/index.ts)、[storage](../src/host/storage/index.ts)、[music-services](../src/host/music-services/index.ts)                                                                                                  |
| 宿主音乐业务 | 队列、播放协调、Media3、本地歌单、最近播放                | [queue](../src/host/queue/index.ts)、[playback](../src/host/playback/index.ts)、[Media3](../src/host/media-engine/index.ts)、[playlists](../src/host/playlists/index.ts)、[history](../src/host/history/index.ts)              |
| 宿主界面     | 导航、音乐库、搜索、播放器与插件管理                      | [默认布局](../src/host/rewind/index.tsx)、[音乐库](../src/host/rewind-library/index.tsx)、[搜索](../src/host/search/index.ts)、[播放器](../src/host/rewind-player/index.tsx)、[插件管理](../src/host/plugin-manager/index.tsx) |
| 音源插件     | 本地媒体、在线目录、授权和平台页面                        | [本地音乐](../plugins/local/index.ts)、[网易云音乐](../plugins/netease/index.ts)、[QQ 音乐](../plugins/qqmusic/index.ts)                                                                                                       |
| 可选后端     | 独立 MIDI 会话                                            | [MIDI 插件](../plugins/midi-engine/index.ts)                                                                                                                                                                                   |

[composition.json](../plugins/composition.json)定义 APK 随附的插件。首次启动预装本地音乐、网易云音乐和 QQ 音乐，「内置插件」提供 MIDI 后端。Cordis 按服务依赖启动宿主模块和插件。官方插件与社区插件使用相同的签名包格式。

应用与测试使用严格 TypeScript/TSX，工程配置和工具脚本使用 ESM。Metro 和 React Native Gradle 插件打包宿主；[插件打包器](../packages/plugin-sdk/pack-plugin.mjs)用 TypeScript 读取静态清单、esbuild 生成完整模块，再用 Babel 转换块级绑定后签名为 `.orp` 包。转换覆盖插件源码和 esbuild 导出 getter，保持当前 Hermes 动态加载路径中的循环闭包语义。[打包回归](../packages/plugin-sdk/pack-plugin.test.mjs)

插件可打入自己的纯 JS 依赖，共享模块以打包器和宿主模块表为准。`@openrewind/core/ui` 提供宿主编译的底部面板与动效组件，插件包从宿主加载其 Reanimated worklet。Android 原生代码须纳入 APK 构建，或由已安装的独立 Android 服务提供。[共享界面](../packages/core/ui.ts) · [宿主模块表](../src/runtime/nativeModules.ts) · [菜单打包回归](../packages/plugin-sdk/pack-plugin.test.mjs)

项目尚未发布首个稳定版。当前使用 `apiVersion: 1`，允许接口和数据格式发生破坏性变更，不提供旧单文件音源、JSON 页面扩展和业务数据的兼容迁移。

## 插件入口与服务依赖

完整插件导出 `manifest` 和 `apply(ctx, config)`，可同时导出 `inject` 与符合 Standard Schema 的 `Config`。静态清单包含 `id`、`name`、`version`、`apiVersion`；配置校验和依赖注入交给 Cordis。运行时为每个插件创建带 `pluginId` 的上下文，并通过 `ctx.use()`加载模块。[接口](../packages/core/index.ts) · [模块求值](../src/runtime/evaluate.ts)

插件共享宿主的 Hermes、React、React Native 和 Cordis 实例，可以提供真实 React Native 组件。完整插件属于受信任代码，能够访问应用的 JS 与原生能力。签名用于核验包完整性和同一标识的更新身份，共享模块表用于模块解析；二者都不构成代码沙箱。

插件通过上下文服务协作。必需服务写入 `inject`。服务消失时，Cordis 撤回消费者作用域，服务恢复后重新启动。可选能力用 `ctx.inject()` 建立子作用域。[插件运行时](../src/runtime/PluginRuntime.ts)

服务方法通过调用上下文的 `this.ctx.effect()` 登记资源，注册属于调用插件。需要固定数据归属的服务捕获创建时的上下文，例如回听歌单始终写入宿主歌单模块的命名空间。用于上下文绑定的方法保留在原型上。[音乐注册表](../src/host/music-services/index.ts) · [存储服务](../src/host/storage/index.ts)

## 可逆作用域与界面生命周期

可逆指插件停止后撤回其运行时资源，包括服务、页面、插槽贡献、订阅、计时器、请求和媒体会话。已经完成的磁盘写入、平台操作和其它外部副作用不会因 `dispose()`自动撤销。业务数据保留和删除由拥有该数据的插件明确实现。

模块顶层用于声明，需要释放的资源在 `apply()`或子作用域内创建，并登记实际清理函数。异步清理须返回可以等待的 Promise；有顺序要求的清理放在同一函数中逐项等待。请求取消与结果失效是两个要求：可取消的工作应中断，不能取消的底层任务也不得将迟到结果交给已停止的插件。[音源作用域](../src/host/shared/source.ts)

宿主通过 `ctx.pages` 开放独立扩展页面。页面 ID 在插件内唯一，宿主按插件 ID 加前缀。默认入口位于「音源与设置 → 插件管理 → 社区扩展」，详情页可以关闭列表入口。每个条目保存注册者上下文，由 `PluginView` 传给组件。[页面接口](../packages/core/index.ts) · [PluginView](../packages/core/view.tsx)

根布局负责正常界面的背景与安全区域间距。宿主提供安全区域上下文，恢复页自行处理系统栏，避免外层固定背景覆盖插件主题。

撤回条目时，UI 服务先更新注册表和导航，再等待已挂载实例解除绑定。`PluginView`通过 React layout effect 登记与解除挂载；同一条目并发撤回时共用卸载完成信号。因此，注册表删除或页面从列表消失都不能单独证明清理完成。React 卸载确认也不会等待任意异步 effect 清理；需要等待的网络、存储与原生资源释放仍须交给 Cordis 作用域管理。[注册与卸载确认](../src/host/ui/index.ts) · [真实 React 卸载回归](../src/runtime/ui.test.tsx)

宿主为每次页面导航创建独立实例键并保留参数。原生返回操作通过 `syncStack()` 同步当前栈的前缀，过期事件无法恢复已撤回的实例。撤回页面注册会清除其全部栈实例，并等待前后台组件卸载。[页面栈回归](../src/runtime/navigation.test.tsx)

首页、资料库和搜索各有独立的原生导航栈。切换标签保留详情和浏览位置。设置和「音源与插件」等管理页隐藏标签栏，保留迷你播放条。撤回插件页面时，宿主按实例键清理对应标签的导航记录。[主界面](../src/host/rewind/src/screens/Home.tsx) · [音源与插件](../src/host/plugin-manager/index.tsx) · [导航适配](../src/host/rewind/src/navigation/PluginPages.tsx)

首页优先展示含可用音源的回听歌单，再选已登录平台的歌单。没有个人歌单可用时，首栏首张卡片可通过 `playlistId` 提供点播，宿主按需读取该音源的歌单曲目。「继续收听」按录音分组，保留最近播放的引用。平台专属入口在「音源与设置」中按音源展示。栏目声明 `personalized`、`charts`、`popular`、`new_releases`、`stations` 或 `categories` 槽位。宿主仅渲染已注册并满足账号要求的栏目。本地音乐来源直达设备曲库。[发现契约](../packages/music/discovery.ts) · [首页发现](../src/host/rewind/src/screens/DiscoveryFeed.tsx)

资料库默认交错排列歌单、专辑和艺人，各来源独立分页。喜爱歌曲和下载可直接打开，分类和来源分行筛选。回听代表宿主管理的歌单与收藏，设备文件来自 Android 媒体库，平台选项对应账号数据。「喜爱歌曲」按曲目引用聚合回听与已授权音源喜爱。下载按曲目的原始来源筛选，仍有离线副本的停用音源可在「已下载」中筛选。[资料库首页](../src/host/rewind-library/LibraryHome.tsx) · [聚合入口](../src/host/rewind-library/AllFavorites.ts)

应用布局、底部播放器和插件管理由宿主提供。Android 重建界面时，新运行时等旧运行时释放界面服务与存储绑定后启动。启动失败后重试会先释放旧运行时，再创建新实例。渲染失败后重试会重新挂载界面。恢复页可启停、安装和恢复预装插件。[应用布局](../src/host/rewind/src/App.tsx) · [恢复入口](../src/runtime/Root.tsx)

宿主在主导航上方承载播放面板。迷你条与全屏面板共用展开进度，歌词和队列在面板内切换。评论和换源面板覆在播放器上，优先接收系统返回。弹层关闭后，播放器依次处理队列、歌词和全屏返回。进度条和歌词定位保持播放或暂停状态。[播放器](../src/host/rewind-player/player/index.tsx)

## 播放归属与生命周期

音乐接口将搜索和取流、队列、播放协调、媒体执行分开。音源返回 `PlaybackResource`，其中 `kind`标识资源种类，`payload`由对应后端解释。音源不选择页面、队列或具体原生播放器。后端声明 `supports(kind)`并创建 `PlaybackSession`，负责播放、暂停、定位、状态订阅与释放。[音乐契约](../packages/music/index.ts)

业务队列由宿主管理，每个位置拥有独立 `entryId`，同一首歌可以重复入队。随机与循环可独立设置。循环可选关闭、列表循环或单曲循环。插播项优先于集合曲目，插播清空只移除未播插曲。重排限定在各段内，随机顺序与集合原始顺序分别维护。页面、自动下一首和系统媒体上下首调用同一播放服务。原生 Media3 服务维护当前媒体项、音频焦点和系统媒体会话。停用音源或后端后保留队列中的曲目引用。[队列](../src/host/queue/index.ts) · [播放协调](../src/host/playback/index.ts)

从专辑页顺序点播时，曲目列表与当前曲目一同替换，沿用平台提供的专辑曲序并关闭随机。将专辑排到下一首时，使用相同曲序插入待播段首位。[专辑页](../src/host/shared/catalog-ui/AlbumPage.tsx) · [播放命令](../src/host/shared/rewind-ui/player/commands.ts)

宿主在歌曲实际进入播放状态后记录曲目，并持久化队列、播放顺序、模式和位置。恢复只在队列为空时执行，重新解析当前曲目并定位，保持暂停。「启动时自动加载上次播放」默认关闭。平台听歌统计由相应音源处理。[历史服务](../src/host/history/index.ts) · [恢复入口](../src/host/rewind-player/player/PlayerLayer.tsx) · [设置默认值](../src/host/shared/rewind-ui/settings/defaults.ts)

播放协调器先检查所属音源。已有应用离线副本时使用本地文件，在线点播时向音源请求新的播放资源。对声明支持音质选择的音源，按当前网络传递播放档位。协调器从按 ID 排序的后端注册表中选择首个支持该资源种类的后端。服务缺失报告不可用，解析或执行失败保留错误。

切歌、暂停准备中的歌曲或撤回提供者时，旧请求失效并取消。当前会话先解除订阅、完成释放，再准备下一项。取消后才返回的准备结果仍须释放，不能恢复旧歌曲。活动会话释放失败会报告错误并阻止继续准备，避免重叠播放。原生后端还需跟踪准备中的会话，响应取消并在自身作用域退出时等待释放。[播放回归](../src/runtime/music.test.ts) · [Media3 后端](../src/host/media-engine/index.ts)

系统上下首指令、列表播放和队列编辑调用音乐服务。JS 播放器界面订阅快照并发出命令。网易云在自身作用域注册私人电台、播放统计和播放结束处理。[界面播放命令](../src/host/shared/rewind-ui/player/commands.ts) · [私人电台](../plugins/netease/ui/registerRadio.ts)

[播放桥](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPlaybackModule.kt)按会话 ID 连接后端配置的 Media3 服务，旧会话事件不能修改新会话。稳定歌曲身份写入媒体项 ID，媒体 URI 与供应商资源单独传递。资源可以没有 URI，由伴生服务的 `Player`适配其 SDK；宿主不解释供应商资源或创建虚构地址。字段、事件及双方回收责任见[伴生 APK 播放协议](development.md#伴生-apk-播放协议)。

连接独立应用时，[媒体代理](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginAudioProvider.kt)按会话授予本地媒体与封面读取权限，并在释放时撤回授权。暂停或进入后台后停止界面进度轮询，后台音频由原生服务继续维护。

默认 Media3 后端处理 `media.uri`，其 Android 服务源码归属[媒体后端插件](../src/host/media-engine/android/)，构建时纳入宿主 APK。可选 MIDI 插件处理 `media.midi`，连接独立 MIDI 引擎 APK。本地音源根据系统媒体类型选择这两种资源；找不到支持该资源的后端时，播放快照用 `missingBackendFor` 标明资源类型。播放器可直达播放后端管理，安装或启用后可重试原队列项。MIDI 后端准备失败时，播放快照保留后端 ID，界面提示检查独立引擎应用。[本地资源解析](../plugins/local/index.ts) · [MIDI 插件](../plugins/midi-engine/index.ts)

官方媒体内核通过 `CacheDataSource`与 LRU 缓存读写音频，缓存上限、音频焦点和通知控制设置由该内核持久保存并应用。系统音量和均衡器入口通过原生桥提供；这些官方内核设置不管理第三方伴生 APK 的内部缓存或 SDK 状态。原生模块退出时结清待回调任务、清理计时器和对话框，媒体服务释放播放器、会话与缓存引用。[内核缓存](../src/host/media-engine/android/src/main/java/io/github/openrewind/mediaengine/MediaEngineCache.kt) · [原生控制桥](../android/app/src/main/kotlin/io/github/openrewind/RewindAudioControlsModule.kt)

退出应用遵循 Activity 和 React Native 生命周期，清理由所属插件及原生模块执行。不以提前强制销毁 ReactHost 代替媒体资源释放。

## 歌曲与搜索边界

`Track.ref`中的 `sourceId`与 `trackId`共同标识歌曲，独立于插件版本、签名和临时播放地址。同名歌曲或不同来源的同 ID 歌曲不能合并。歌单保存身份与展示元数据，播放时交回对应音源解析；音源停用后引用仍然保留。[曲目类型](../packages/music/index.ts) · [歌单实现](../src/host/playlists/index.ts)

`crossSource.alternatives()` 向其它已启用音源查找同一录音。匹配使用归一化标题、艺人、专辑和时长，各候选保留自己的曲目引用。调用方可取消请求，单个音源的失败与其它音源返回的候选一同交回调用方。[换源匹配](../src/host/cross-source/index.ts)

播放器通过 `playback.switchSource(entryId, track)` 换源。协调器先释放原会话，等候选准备和定位成功再替换队列项，保留暂停意图与插播顺序。失败时保留原引用，重新播放需要重新取流。换源面板按当前队列项、曲目引用和账号记录失败原因。[换源回归](../src/runtime/music.test.ts)

喜爱默认存入回听，已有偏好继续生效。「同步原音源」和「同时收藏」在账号已登录且支持写入时使用平台喜爱，其他情况存入回听。歌曲、歌单、艺人和专辑的心形按钮可长按选择收藏位置。平台写入须核对当前账号，收到确认后才发布状态。[喜爱策略](../src/host/music-library/favoritePolicy.ts) · [歌曲收藏](../src/host/rewind-library/FavoriteControl.tsx) · [集合收藏](../src/host/rewind-library/CollectionFavorite.tsx)

音源实现搜索与播放资源解析，可按需提供歌单、歌词、歌手与专辑曲目、账号喜爱及评论。宿主按能力显示入口，向音源传入稳定的曲目标识和取消信号。内置音源的详细目录页面使用内部适配器，各自维护授权会话并校验平台响应。[音源接口](../packages/music/index.ts) · [账号喜爱](../packages/music/favorites.ts) · [评论](../packages/music/comments.ts) · [平台目录适配](../src/host/shared/catalog-ui/services/officialCatalog.ts)

目录调用方通过 `catalog.api.withSignal(signal)` 绑定自身作用域。界面插件在撤回页面前取消目录请求，音源和其他消费者继续运行。按分钟设置的睡眠定时由播放器界面在退出作用域时清理。播放协调器在当前曲目结束时优先处理 `sleepAtEnd`，暂停并复位进度，跳过电台续播与循环。切换曲目会清除标记，换源时保留。

本地音源通过 Android 媒体权限读取 MediaStore，以媒体记录 ID 定位歌曲。全局搜索、资料库聚合和跨源匹配传入 `requestPermission: false`，未授权时跳过设备曲目。用户打开设备文件或指定设备来源搜索时可申请权限。关键词查询按歌名、艺人和专辑筛选，每页最多返回 50 首，使用最后一首的记录 ID 续查。设备歌曲浏览和本地匹配仍可读取完整列表。停用音源会撤回设备音乐页面、封面读取和媒体文件删除服务，设备文件保留。[本地音源](../plugins/local/index.ts) · [媒体查询](../android/app/src/main/kotlin/io/github/openrewind/RewindMediaStoreModule.kt)

宿主按原始曲目引用保存入库时间、回听收藏和离线文件索引，也按来源与标识保存收藏的艺人和专辑。平台收藏通过带来源名的操作提交，宿主等待平台确认后更新对应账号状态。歌曲、艺人和歌单收藏失败时，用户可以打开平台原页，返回后重新读取状态。离线下载写入应用专用目录，完成后登记索引。播放时优先使用该文件，仍检查来源是否启用。清理播放缓存、移除应用下载和删除设备媒体是三个独立操作。[资料库](../src/host/music-library/index.ts) · [收藏控件](../src/host/rewind-library/FavoriteControl.tsx) · [平台页面](../src/host/shared/catalog-ui/platformPage.ts) · [离线下载](../src/host/music-library/offline.ts)

专辑下载按曲序逐首保存，跳过已有离线副本。遇到正在下载的单曲时，等待该任务完成。取消整张下载会停止本批发起的当前下载，保留已完成的曲目和其它页面先前发起的任务。单曲失败时本批停止，再次下载从缺少的曲目继续。专辑页按离线索引显示已完成首数和总曲数。[专辑下载按钮](../src/host/shared/catalog-ui/album/AlbumDownload.tsx) · [顺序下载与取消回归](../src/host/music-library/offline.test.ts)

网易云与 QQ 音源在空查询时不联网。两家音源各自管理授权会话和目录请求，并注册账号、目录详情与搜索分类。停用音源会撤回其页面和分类。网易云使用扫码登录，QQ 音乐使用网页授权。界面等对应音源的 `acceptWebSession()` 成功后保存头像、昵称等展示资料。[网易云界面](../plugins/netease/ui/views.tsx) · [QQ 音乐界面](../plugins/qqmusic/ui/views.ts)

用户页按音源和来源内用户标识加载资料。音源可提供公开歌单、专属操作或平台主页链接。网易云提供公开歌单和用户操作，QQ 音乐使用搜索资料和平台主页链接。搜索结果、评论作者和歌单创建者进入同一页面。[用户详情契约](../packages/music/entities.ts) · [用户页](../src/host/shared/catalog-ui/UserPage.tsx)

艺人页按来源内艺人标识读取曲目。作品、音画和平台收藏按音源能力显示，各区块独立处理加载与失败。点播使用来源返回的曲序，点作品进入统一专辑页。视频拿到播放地址后，更多操作菜单可复制链接或交给 Android 打开。[艺人详情契约](../packages/music/entities.ts) · [艺人页](../src/host/shared/catalog-ui/ArtistPage.tsx) · [视频页](../src/host/shared/catalog-ui/Video.tsx)

宿主与内置音源共用应用语言偏好。首次启动使用简体中文。语言设置保存成功后重启进程，独立加载的音源包在启动时读取同一个原生语言值。[语言桥接](../android/app/src/main/kotlin/io/github/openrewind/RewindDeviceModule.kt)

每个在线音源管理一个授权账号。账号页订阅音源的展示资料。登录与退出通知携带来源，歌单和平台收藏据此刷新对应账号。退出会清除该平台的会话、本人歌单、喜欢记录和歌单缓存。歌单刷新在保存结果前再次核对登录身份，避免旧请求覆盖新账号。[账号存储](../src/host/shared/catalog-ui/storage/users.ts) · [音源详情](../src/host/rewind/src/screens/MusicSource.tsx) · [歌单刷新](../src/host/rewind-library/HomeContent.tsx)

资料库统一展示回听和各音源收藏的歌曲、艺人及专辑。歌单、歌曲、艺人及专辑共用来源筛选，混合列表用图标标明收藏来源。需要登录的音源通过账号注册项提供登录入口。回听收藏会直接出现在「歌曲」，历史入库记录和按设置随设备歌单入库的歌曲也在此显示。取消回听收藏保留独立的入库记录和下载文件。「全部音源」遇到相同引用时，歌曲和艺人优先显示回听条目，专辑优先显示平台收藏。来源筛选可分别查看各自的收藏。各来源保留顺序、分页游标和错误状态。切换账号、停用音源或离开页面时取消待处理的读取。设备歌曲的艺人和专辑详情通过 MediaStore 标识读取曲目。[收藏列表](../src/host/rewind-library/LibrarySongs.tsx) · [本地音源](../plugins/local/index.ts)

第三方响应先作为 `unknown`接收并校验，HTTP 与平台拒绝原因应保留。网易云取流拒绝试听地址。账号、会员和整曲授权由平台决定，客户端不内置账号 Cookie 或云凭据。评论列表由宿主按音源游标续页，音源实现 `post` 后才显示输入框。[评论页](../src/host/shared/catalog-ui/CommentPage.tsx)

宿主匹配服务支持查找在线歌词和本地曲目。设备文件默认由用户在歌词页发起查询，开启自动匹配后，切歌时会向在线音源发送歌名和艺人。查询失败在歌词页重试，切歌时取消旧请求。离线下载按选定曲目的原始来源取流。[匹配服务](../src/host/cross-source/index.ts) · [离线下载](../src/host/music-library/offline.ts)

搜索框旁的筛选菜单可切换全部、资料库和已启用音源。闲置页展示近期搜索与带来源的主题分类。提交后，「综合」显示高匹配实体及单曲。实体分类由音源能力生成。点来源数量打开面板，查看专辑、时长和下载状态。单个音源的搜索失败可在原页重试。[搜索入口](../src/host/search/SearchPage.tsx) · [多音源结果](../src/host/search/results/AggregateSearchResults.tsx)

Android 接收共享文本后，将歌曲链接交给已启用的音源识别。官方音源核对平台链接和曲目标识，再查询对应歌曲。链接详情沿用统一的播放、插播和加入歌单操作。播放协调器按原始来源解析播放资源，平台歌单按曲目来源和目标账号校验写入。[链接页](../src/host/search/TrackLinkPage.tsx) · [音源接口](../packages/music/index.ts)

聚合结果按标准化后的歌名、歌手与专辑匹配录音，时长差在两秒以内且每个来源仅匹配一项时合为一行。点歌名优先播放最近手选成功的候选，断网时跳过未下载的在线偏好。无可用偏好时依次选设备文件、已下载版本和首个候选。播放授权与后端可用性在取流和准备时确认。各曲目仍保留自己的身份。各来源独立维护加载、错误与分页游标，单个来源失败不抹除其它结果。切换来源、提交新关键词或页面退出后，旧请求不能覆盖当前结果。资料库搜索包含保存的曲目、本地歌单与设备歌曲。[搜索入口](../src/host/search/SearchPage.tsx) · [在线建议](../src/host/search/results/catalogSuggestions.ts) · [录音匹配](../src/host/search/results/recordings.ts) · [聚合请求与匹配回归](../src/runtime/aggregateSearch.test.ts)

## 安装与数据保护

安装先校验完整包格式、清单、接口版本、大小和 RSA 签名。同一插件 ID 的更新须使用原公钥，保留配置与启停状态；每条安装记录由 Android `AtomicFile`替换，操作串行执行。原生安装不执行插件代码。模块求值、配置校验或 `apply()`失败发生在后续激活阶段，会显示为插件失败，不能把安装记录原子替换解释为激活失败时自动恢复旧版。[安装存储](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPackagesStore.kt) · [运行时协调](../src/runtime/PluginRuntime.ts)

启停、配置变更和代码替换由运行时串行协调。替换前等待旧作用域退出，再启动新实例。一个插件启动失败不阻止独立插件加载。缺少服务的消费者保留安装记录和配置，等待依赖恢复；不因提供者卸载而一并删除消费者。

首次初始化按默认组合安装插件。首发前官方随附插件固定为 `1.0.0`。Debug 和 standalone 构建按随附包内容识别更新，刷新已安装的同签名插件，保留配置和启停状态。恢复默认组合补齐缺少项并启用已有项。「内置插件 → 重新安装」可手动安装随附代码。[原生包管理](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPackagesModule.kt)

存储服务以 `pluginId`划分键名，缺少键时使用调用方给出的初值，解析与写入错误向调用方传播。该命名空间约束数据归属，不是受信任插件之间的安全隔离。普通卸载删除安装记录，保留插件存储和其它插件持有的曲目引用。若需删除业务数据，应由数据拥有者提供明确操作。

网易云和 QQ 音乐分别在各自的命名空间保存账号展示资料、歌单和收藏。停用音源会等待已开始的写入结束，并拒绝排队中的写入。[账号存储](../src/host/shared/catalog-ui/accounts.ts) · [停用回归](../src/runtime/rewindStorage.test.ts)

在线音源向平台提交前校验曲目来源和目标歌单的写入权限。浏览可展示只读歌单，添加时可选择设备歌单或所属音源的可写歌单。设备歌单使用独立存储键，旧开发构建的本地歌单不迁入新格式。[歌单目标](../src/host/playlists/destinations.ts) · [网易云歌单](../plugins/netease/sourcePlaylists.ts) · [QQ 音乐歌单](../plugins/qqmusic/sourcePlaylists.ts)

统一歌单页按来源和歌单标识读取曲目。回听歌单订阅设备存储，平台歌单通过音源读取。歌单与专辑共用封面头部和播放控件。歌单筛选、排序和批量选择在同一页完成。可编辑回听歌单支持调整顺序和用同一录音的其他音源版本替换曲目。[歌单详情](../src/host/rewind-library/CollectionPage.tsx) · [集合头部](../src/host/shared/catalog-ui/CollectionHeader.tsx)

设备歌单由宿主管理，停用本地音乐音源后仍可浏览和编辑。歌单保存多个音源的曲目引用，按音源和曲目标识去重。设备歌单服务串行执行编辑，每次编辑基于上一次成功写入的快照。目标歌单已删除时添加操作报错。批量添加按所选顺序移到歌单开头。筛选后的删除只提交选中曲目。[歌单服务](../src/host/playlists/index.ts) · [歌单写入目标](../src/host/playlists/destinations.ts)

歌单写入成功后服务才发布新快照，失败时保留原快照并报告错误。启用「加入本地歌单时加入资料库」后，先保存歌单，再更新资料库。如果后一步失败，界面说明歌单已保存，可重试加入资料库。插件停止时拒绝新编辑，等待已接受的歌单写入完成。[并发、失败与停用回归](../src/runtime/ui.test.tsx)

## 界面反馈与验收边界

共享界面从主题 token 读取圆角、间距、字号及动效参数。动效组件通过 `ReducedMotionContext` 读取系统减少动态效果设置。[主题 token](../src/host/shared/rewind-ui/theme/tokens.ts) · [动效上下文](../src/host/shared/rewind-ui/theme/motion.tsx)

`ActionMenu` 在底部面板展示图标和操作名。键盘收起后打开菜单。Android 返回、点按面板外部或向下拖动把手可关闭菜单。危险操作须经确认后执行。歌词设置在字号达到上下限时停用相应按钮，有译文时才提供翻译开关。[操作菜单](../src/host/shared/rewind-ui/components/ActionMenu.tsx) · [歌词设置](../src/host/rewind-player/player/LyricsView.tsx)

界面通过数据和命令连接服务，React 组件管理输入、展开状态等本地交互。异步操作在所属控件反馈等待与失败，避免重复提交。页面离开或当前歌曲切换后，旧请求不能覆盖当前反馈。动画必须可中断，遵循系统减少动态效果设置；动画完成不代表网络、播放或持久化已经完成。

播放器面板与封面共享界面线程上的展开进度。竖向手势释放时按位移和速度选择停靠位置，手势取消时回到原位置。收起完成后才重置歌词和队列视图，过渡期间可反向展开。减少动态效果时停用面板位移、封面变形和背景流动。进度条在界面线程跟随拖动，时间与歌词订阅预览位置，松手后按当前队列项提交定位。[播放面板](../src/host/rewind-player/player/PlayerSheet.tsx) · [进度控件](../src/host/rewind-player/player/SeekBar.tsx)

专辑、歌单和电台详情共用封面、标题与元数据布局，播放及排序命令由各页提供。专辑、艺人及统一歌单详情的更多操作使用共享底部菜单，各页按支持的能力提供操作。媒体行使用方形封面，歌手和用户头像使用圆形。共用封面组件在图片缺失或加载失败时显示占位图。[详情头部](../src/host/shared/catalog-ui/CollectionHeader.tsx) · [详情菜单](../src/host/shared/rewind-ui/features/tracks/OverflowMenu.tsx) · [媒体行](../src/host/shared/rewind-ui/components/MediaRow.tsx) · [封面组件](../src/host/shared/rewind-ui/components/Artwork.tsx)

宿主按音源 ID 和来源内专辑 ID 打开统一专辑页。音源通过 `albumDetails` 返回有序曲目、专辑资料和可选的平台链接或收藏操作。本地音乐从 MediaStore 读取专辑，网易云与 QQ 音乐在各自的插件内解析平台响应。专辑心形按钮遵循默认收藏策略，长按可分别调整回听与平台状态。平台确认写入后刷新对应账号的收藏列表，失败时可在「收藏位置」重新读取状态。全部音源列表中，同源的同一张专辑优先显示平台收藏。导航栏与封面区顶部共用封面取色。发行日期、发行公司和简介位于曲目列表之后，较长的简介可以展开。[专辑接口](../packages/music/entities.ts) · [专辑布局](../src/host/shared/catalog-ui/AlbumPage.tsx) · [集合收藏](../src/host/rewind-library/CollectionFavorite.tsx)

接入侧滑操作的曲目行在同一列表内一次展开一行。喜爱按钮遵循默认喜爱策略。已入库歌曲可从歌曲菜单移除入库记录。下载操作按音源能力、下载任务和离线副本状态提供下载、取消或移除。[曲目侧滑](../src/host/shared/rewind-ui/features/tracks/SwipeTrackRow.tsx) · [资料库与下载操作](../src/host/shared/rewind-ui/features/tracks/useLibraryActions.ts)

外观默认跟随 Android 明暗主题，用户可在设置中固定浅色或深色。朱砂红为品牌强调色。切换主题时重绘界面，当前页面与播放会话保留。全屏播放器、迷你播放条和专辑详情在封面加载后通过图片管线取色，在线封面复用图片缓存。背景色与副标题文本的对比度至少为 4.5:1，封面缺失时使用主题底色。[主题配色](../src/host/shared/rewind-ui/theme/artworkColors.ts) · [封面取色桥](../android/app/src/main/kotlin/io/github/openrewind/RewindArtworkModule.kt) · [配色与对比度回归](../src/host/shared/rewind-ui/theme/artworkColors.test.ts)

「关于」默认显示完整的回听标志，描边随明暗主题取色。点击后播放一次描边动画，结束时恢复静态标志。启用减少动态效果时显示静态标志。[关于页](../src/host/rewind/src/screens/About.tsx)

运行时、音乐服务和 UI 的 Jest 回归使用真实 Cordis；UI 回归通过 React 渲染验证上下文归属、实际卸载及歌单写入时序。SDK 的 Node 回归验证独立 TSX 包、共享模块和签名产物。这些检查覆盖 JS 与打包边界，网络、存储和原生 mock 不能证明设备上已经完成安装、持久化或音频播放。[运行时回归](../src/runtime/PluginRuntime.test.ts) · [音乐回归](../src/runtime/music.test.ts) · [UI 回归](../src/runtime/ui.test.tsx) · [SDK 回归](../packages/plugin-sdk/pack-plugin.test.mjs)

设备验收应记录构建提交、插件组合和实际操作，分别核对安装、启动、前后台播放、系统媒体指令、URI 授权及作用域释放。当前续测归[问题清单](tasks.md)；[旧音源双路径](validation-history.md#2026-11-21--api-24-音源双路径)、[旧官方插件与 MIDI 引擎](validation-history.md#2026-11-21--官方插件与独立-midi-引擎)、[旧页面扩展基线](validation-history.md#2026-11-22--独立页面扩展与原生播放基线)保留为历史记录，不作为当前完整插件组合的验收结果。
