# 架构约束

回听 OpenRewind 是基于 Cordis 组合的 Android 音乐播放器。本文定义宿主、插件和原生能力之间的职责及生命周期约束。操作与构建步骤见[开发指南](development.md)，未完成的设备验证见[问题与续测](tasks.md)。

## 工程边界

宿主负责启动 React Native、创建 Cordis 上下文、读取与管理插件包，以及在插件界面不可用时提供恢复入口。音乐业务、服务注册表和正常应用界面由插件实现。宿主不根据插件标识选择音乐来源、播放器页面或业务实现。[入口](../index.js) · [宿主启动与恢复](../src/runtime/Root.tsx) · [插件运行时](../src/runtime/PluginRuntime.ts)

| 层次           | 职责                                                      | 实现入口                                                                                                                                                                                                             |
| -------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 宿主           | React Native 启动、共享模块、插件安装与生命周期、恢复界面 | [runtime](../src/runtime/)                                                                                                                                                                                           |
| 公共接口       | 上下文、UI、存储、插件管理，以及音乐领域契约              | [core](../packages/core/index.ts)、[music](../packages/music/index.ts)                                                                                                                                               |
| 基础插件       | UI 注册、命名空间存储、音源与后端注册表                   | [ui](../plugins/ui/index.ts)、[storage](../plugins/storage/index.ts)、[music-services](../plugins/music-services/index.ts)                                                                                           |
| 音乐业务插件   | 队列、播放协调、本地歌单、最近播放与恢复快照              | [queue](../plugins/queue/index.ts)、[playback](../plugins/playback/index.ts)、[playlists](../plugins/playlists/index.ts)、[history](../plugins/history/index.ts)                                                     |
| 界面插件       | 倒带默认界面、导航、播放器展示与插件管理                  | [rewind](../plugins/rewind/index.tsx)、[plugin-manager](../plugins/plugin-manager/index.tsx)                                                                                                                         |
| 音源与后端插件 | 搜索与资源解析、媒体会话实现                              | [local](../plugins/local/index.ts)、[netease](../plugins/netease/index.ts)、[qqmusic](../plugins/qqmusic/index.ts)、[media-engine](../plugins/media-engine/index.ts)、[midi-engine](../plugins/midi-engine/index.ts) |

[composition.json](../plugins/composition.json)定义 APK 随附的插件及首次预装范围。`preinstall: false` 的插件保留在「内置插件」目录，供用户安装。组合文件不定义插件角色或启动顺序；服务依赖由 Cordis 处理。官方插件和第三方插件使用相同的入口、接口和包格式。

「倒带界面」提供默认根布局和导航。「倒带音乐库」注册首页内容和最近播放，「聚合搜索」注册搜索页。「倒带播放器界面」注册播放层和歌曲操作弹层，播放层在队列与播放服务可用时挂载。历史服务可选，停用后仍可控制播放。「本地歌单」注册歌单页并持久保存歌单。`app-shell`、`library`、`player`作为可选界面插件随包提供，未默认安装。[默认界面](../plugins/rewind/index.tsx) · [音乐库](../plugins/rewind-library/index.tsx) · [播放器界面](../plugins/rewind-player/index.tsx) · [本地歌单](../plugins/playlists/index.ts)

应用与测试使用严格 TypeScript/TSX，工程配置和工具脚本使用 ESM。Metro 和 React Native Gradle 插件打包宿主；[插件打包器](../packages/plugin-sdk/pack-plugin.mjs)用 TypeScript 读取静态清单、esbuild 生成完整模块，再用 Babel 转换块级绑定后签名为 `.orp` 包。转换覆盖插件源码和 esbuild 导出 getter，保持当前 Hermes 动态加载路径中的循环闭包语义。[打包回归](../packages/plugin-sdk/pack-plugin.test.mjs)

插件可打入自己的纯 JS 依赖，共享模块以打包器和宿主模块表为准。根布局的 `MenuProvider` 和各插件的菜单组件通过宿主共享同一个 `react-native-popup-menu` 实例，以便读取同一个 React Context。Android 原生代码须纳入 APK 构建，或由已安装的独立 Android 服务提供。[宿主模块表](../src/runtime/nativeModules.ts) · [菜单打包回归](../packages/plugin-sdk/pack-plugin.test.mjs)

项目尚未发布首个稳定版。当前使用 `apiVersion: 1`，允许接口和数据格式发生破坏性变更，不提供旧单文件音源、JSON 页面扩展和业务数据的兼容迁移。

## 插件入口与服务依赖

完整插件导出 `manifest` 和 `apply(ctx, config)`，可同时导出 `inject` 与符合 Standard Schema 的 `Config`。静态清单包含 `id`、`name`、`version`、`apiVersion`；配置校验和依赖注入交给 Cordis。运行时为每个插件创建带 `pluginId` 的上下文，并通过 `ctx.use()`加载模块。[接口](../packages/core/index.ts) · [模块求值](../src/runtime/evaluate.ts)

插件共享宿主的 Hermes、React、React Native 和 Cordis 实例，可以提供真实 React Native 组件。完整插件属于受信任代码，能够访问应用的 JS 与原生能力。签名用于核验包完整性和同一标识的更新身份，共享模块表用于模块解析；二者都不构成代码沙箱。

插件通过上下文服务协作，不导入另一个插件的运行中实例。必需服务写入 `inject`；服务消失时，Cordis 撤回消费者作用域，服务恢复后重新启动。可选能力用 `ctx.inject()`建立子作用域。例如歌单管理依赖 UI 与存储，播放和「加入歌单」入口在队列、播放服务可用时挂载；停用播放控制后仍可管理歌单。[歌单依赖](../plugins/playlists/index.ts)

提供服务时，区分调用者拥有的注册与提供者拥有的数据。服务方法通过调用上下文的 `this.ctx.effect()`登记资源，注册属于调用插件。需要固定数据归属的服务应捕获创建时的上下文，例如歌单持久化始终写入歌单插件的命名空间，不能随外部调用者改变。用于上下文绑定的方法保留在原型上。[音乐注册表](../plugins/music-services/index.ts) · [存储服务](../plugins/storage/index.ts)

## 可逆作用域与界面生命周期

可逆指插件停止后撤回其运行时资源，包括服务、页面、插槽贡献、订阅、计时器、请求和媒体会话。已经完成的磁盘写入、平台操作和其它外部副作用不会因 `dispose()`自动撤销。业务数据保留和删除由拥有该数据的插件明确实现。

模块顶层用于声明，需要释放的资源在 `apply()`或子作用域内创建，并登记实际清理函数。异步清理须返回可以等待的 Promise；有顺序要求的清理放在同一函数中逐项等待。请求取消与结果失效是两个要求：可取消的工作应中断，不能取消的底层任务也不得将迟到结果交给已停止的插件。[音源作用域](../plugins/shared/source.ts)

UI 服务提供根布局、页面和具名插槽注册。每个条目保存注册者上下文，渲染必须通过 `PluginView`将该上下文传给组件。布局不能用自己的上下文替代页面或插槽贡献者的上下文。[UI 接口](../packages/core/index.ts) · [PluginView](../packages/core/view.tsx)

根布局负责正常界面的背景与安全区域间距。宿主提供安全区域上下文，恢复页自行处理系统栏，避免外层固定背景覆盖插件主题。

撤回条目时，UI 服务先更新注册表和导航，再等待已挂载实例解除绑定。`PluginView`通过 React layout effect 登记与解除挂载；同一条目并发撤回时共用卸载完成信号。因此，注册表删除或页面从列表消失都不能单独证明清理完成。React 卸载确认也不会等待任意异步 effect 清理；需要等待的网络、存储与原生资源释放仍须交给 Cordis 作用域管理。[注册与卸载确认](../plugins/ui/index.ts) · [真实 React 卸载回归](../src/runtime/ui.test.tsx)

页面按 `order`、`id`排序，`location`区分菜单入口、设置入口与隐藏详情。`ui.navigate(id, params)`创建带独立键和参数的页面实例，`ui.stack()`保留返回位置。原生返回操作通过 `syncStack()`同步现有栈前缀；过期事件不能恢复已经撤回的实例。撤回页面注册会清除其全部栈实例，并等待前后台组件全部卸载。根布局退出会清空导航会话，重新启用时从首页开始，其他插件的页面注册仍然保留。[页面栈回归](../src/runtime/navigation.test.tsx)

倒带界面拥有 React Navigation 容器。插件注册的菜单入口加入抽屉，设置入口加入设置页。注册页面通过 `PluginView`挂载，并使用页面自己的上下文；原生导航栈按实例键同步撤回。自带页头的页面可用 `fullScreen` 接管整页。插槽贡献在声明存在时可见；声明者退出会等待贡献组件卸载，贡献者自己的页面和其它能力仍按自身依赖运行。[导航适配](../plugins/rewind/src/navigation/PluginPages.tsx)

应用布局、底部播放器和插件管理页均为插件。宿主保留恢复界面，在 UI 服务、根布局不可用或渲染失败时提供启停、安装与恢复默认组合操作。该入口保证插件组合可以修复，不承担音乐业务。[应用布局](../plugins/rewind/src/App.tsx) · [恢复入口](../src/runtime/Root.tsx)

## 播放归属与生命周期

音乐接口将搜索和取流、队列、播放协调、媒体执行分开。音源返回 `PlaybackResource`，其中 `kind`标识资源种类，`payload`由对应后端解释。音源不选择页面、队列或具体原生播放器。后端声明 `supports(kind)`并创建 `PlaybackSession`，负责播放、暂停、定位、状态订阅与释放。[音乐契约](../packages/music/index.ts)

业务队列由队列插件管理，每个位置拥有独立 `entryId`，同一首歌重复入队也不会混淆。列表循环、随机顺序、单曲循环和下一首插入共用这一队列。页面、自动下一首和系统媒体上下首通过同一播放服务处理。原生 Media3 服务维护当前媒体项、音频焦点和系统媒体会话，不另建业务播放列表。停用队列插件会结束该内存实例；停用某个音源或后端不会删除仍在运行的队列内容。[队列](../plugins/queue/index.ts) · [播放协调](../plugins/playback/index.ts)

历史插件在歌曲实际进入播放状态后记录曲目，并持久化队列、播放顺序、模式和位置。恢复只在队列为空时执行，重新解析当前曲目并定位，保持暂停。默认界面的「启动时自动加载上次播放」控制是否调用恢复。该设置默认关闭。历史记录与平台听歌统计分别由历史插件和相应音源处理。[历史服务](../plugins/history/index.ts) · [恢复入口](../plugins/rewind-player/player/PlayerLayer.tsx) · [设置默认值](../plugins/shared/rewind-ui/settings/defaults.ts)

播放协调器每次准备歌曲时重新向所属音源解析资源，再从按 ID 排序的后端注册表中选择首个支持该种类的后端。当前没有后端优先级协商或跨音源自动匹配。服务缺失报告不可用，解析或执行失败保留错误，不以空结果或假成功代替失败。

切歌、暂停准备中的歌曲或撤回提供者时，旧请求失效并取消。当前会话先解除订阅、完成释放，再准备下一项。取消后才返回的准备结果仍须释放，不能恢复旧歌曲。活动会话释放失败会报告错误并阻止继续准备，避免重叠播放。原生后端还需跟踪准备中的会话，响应取消并在自身作用域退出时等待释放。[播放回归](../src/runtime/music.test.ts) · [Media3 后端](../plugins/media-engine/index.ts)

播放指令与状态通知分开。系统上下首指令、列表播放和队列编辑调用音乐服务。JS 播放器界面订阅快照并发出命令，停用该界面后列表仍可播放和编辑队列。网易云在自身作用域注册私人电台、播放统计和播放结束处理。[界面播放命令](../plugins/shared/rewind-ui/player/commands.ts) · [私人电台](../plugins/netease/ui/registerRadio.ts)

[播放桥](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPlaybackModule.kt)按会话 ID 连接后端配置的 Media3 服务，旧会话事件不能修改新会话。稳定歌曲身份写入媒体项 ID，媒体 URI 与供应商资源单独传递。资源可以没有 URI，由伴生服务的 `Player`适配其 SDK；宿主不解释供应商资源或创建虚构地址。字段、事件及双方回收责任见[伴生 APK 播放协议](development.md#伴生-apk-播放协议)。

连接独立应用时，[媒体代理](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginAudioProvider.kt)按会话授予本地媒体与封面读取权限，并在释放时撤回授权。暂停或进入后台后停止界面进度轮询，后台音频由原生服务继续维护。

默认 Media3 后端处理 `media.uri`，其 Android 服务源码归属[媒体后端插件](../plugins/media-engine/android/)，构建时纳入宿主 APK。可选 MIDI 插件处理 `media.midi`，连接独立 MIDI 引擎 APK。本地音源根据系统媒体类型选择这两种资源；缺少 MIDI 插件或独立服务时应显示不可用或连接错误。[本地资源解析](../plugins/local/index.ts) · [MIDI 插件](../plugins/midi-engine/index.ts)

官方媒体内核通过 `CacheDataSource`与 LRU 缓存读写音频，缓存上限、音频焦点和通知控制设置由该内核持久保存并应用。系统音量和均衡器入口通过原生桥提供；这些官方内核设置不管理第三方伴生 APK 的内部缓存或 SDK 状态。原生模块退出时结清待回调任务、清理计时器和对话框，媒体服务释放播放器、会话与缓存引用。[内核缓存](../plugins/media-engine/android/src/main/java/io/github/openrewind/mediaengine/MediaEngineCache.kt) · [原生控制桥](../android/app/src/main/kotlin/io/github/openrewind/RewindAudioControlsModule.kt)

退出应用遵循 Activity 和 React Native 生命周期，清理由所属插件及原生模块执行。不以提前强制销毁 ReactHost 代替媒体资源释放。

## 歌曲与搜索边界

`Track.ref`中的 `sourceId`与 `trackId`共同标识歌曲，独立于插件版本、签名和临时播放地址。同名歌曲或不同来源的同 ID 歌曲不能合并。歌单保存身份与展示元数据，播放时交回对应音源解析；音源停用后引用仍然保留。[曲目类型](../packages/music/index.ts) · [歌单实现](../plugins/playlists/index.ts)

公共音乐契约还定义队列模式与恢复快照、播放结束扩展、最近播放和本地歌单服务。`Track.catalogTrack`携带音源目录元数据，`MusicSource.catalog`可提供网易云或 QQ 音乐目录协议；界面调用当前注册的目录实例，账号会话与请求仍由音源管理。DTO 类型从 `@openrewind/music`导入，响应校验等运行时代码从 `@openrewind/music/catalog`导入并打入插件包。[目录契约](../packages/music/catalog.ts)

目录调用方通过 `catalog.api.withSignal(signal)` 绑定自身作用域。界面插件在撤回页面前取消目录请求，音源和其他消费者继续运行。后台计时器由播放器界面在退出作用域时清理。

本地音源通过 Android 媒体权限读取 MediaStore，以媒体记录 ID 定位歌曲。空查询返回音乐库，播放解析查询指定记录，不依靠每次扫描整库定位歌曲。倒带界面可用时，本地音源注册「本地音乐」页面。停用音源会撤回页面、封面读取和媒体文件删除服务。停用或卸载音源不删除设备媒体文件。[本地音源](../plugins/local/index.ts) · [媒体查询](../android/app/src/main/kotlin/io/github/openrewind/RewindMediaStoreModule.kt)

网易云与 QQ 音源在空查询时不联网。两家音源各自管理授权会话和目录请求，并注册账号、目录详情与搜索分类。停用音源会撤回其页面和分类。网易云使用扫码登录，QQ 音乐使用网页授权。界面等对应音源的 `acceptWebSession()` 成功后保存头像、昵称等展示资料。[网易云界面](../plugins/netease/ui/views.tsx) · [QQ 音乐界面](../plugins/qqmusic/ui/views.ts)

账号存储分别保存授权身份的展示资料、首页歌单用户和候选用户。切换歌单用户在目标列表读取成功后同时保存用户和列表。旧记录继续以原用户作为首页歌单用户，授权身份从所属音源确认。退出清理该平台的会话和歌单缓存，保留另行选中的公开用户。首页更新在同一次存储操作内确认用户仍有效，音源停用或会话变更会取消旧请求。QQ 音乐未授权时使用访客身份。[账号存储](../plugins/shared/catalog-ui/storage/users.ts) · [首页刷新](../plugins/rewind-library/HomeContent.tsx) · [请求作用域](../plugins/shared/requests.ts)

第三方响应先作为 `unknown`接收并校验，HTTP 与平台拒绝原因应保留。网易云取流拒绝试听地址。账号、会员和整曲授权由平台决定，客户端不内置账号 Cookie 或云凭据。评论、歌词和平台歌单由音源的目录能力提供。通用音源实现搜索与资源解析即可接入聚合搜索和播放。[音源契约](../packages/music/index.ts)

「跨音源匹配」随默认组合安装，负责在线歌词匹配、平台歌单标记本地已有歌曲，以及下载地址缺失时查找备用音源。停用后播放器仍可显示音源自身提供的歌词，下载继续使用曲目所属音源的地址。[匹配服务](../plugins/cross-source/index.ts)

默认搜索选择「全部」，一次查询所有已启用音源的歌曲，按来源分组展示。各来源独立维护加载、错误与分页游标，单个来源失败不抹除其它结果；同名歌曲保持各自来源身份。切换来源、提交新关键词或页面退出后，旧请求不能覆盖当前结果。分页沿用来源返回的游标，不能根据已显示条数猜测页码。选择网易云或 QQ 音乐时，还可使用各自的歌手、专辑、歌单和 MV 搜索。列表播放与加入队列调用同一队列和播放服务。[搜索入口](../plugins/search/SearchPage.tsx) · [聚合请求](../plugins/search/results/AggregateSearch.ts) · [音源回归](../src/runtime/sources.test.ts)

## 安装与数据保护

安装先校验完整包格式、清单、接口版本、大小和 RSA 签名。同一插件 ID 的更新须使用原公钥，保留配置与启停状态；每条安装记录由 Android `AtomicFile`替换，操作串行执行。原生安装不执行插件代码。模块求值、配置校验或 `apply()`失败发生在后续激活阶段，会显示为插件失败，不能把安装记录原子替换解释为激活失败时自动恢复旧版。[安装存储](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPackagesStore.kt) · [运行时协调](../src/runtime/PluginRuntime.ts)

启停、配置变更和代码替换由运行时串行协调。替换前等待旧作用域退出，再启动新实例。一个插件启动失败不阻止独立插件加载。缺少服务的消费者保留安装记录和配置，等待依赖恢复；不因提供者卸载而一并删除消费者。

首次初始化按默认组合安装插件。恢复默认组合补齐缺少项并启用已有项，保留已有代码和配置；「内置插件 → 重新安装」则以 APK 随附包更新对应安装记录。两者均沿用同签名要求，重新安装 APK 本身不覆盖已安装插件代码。[原生包管理](../android/app/src/main/kotlin/io/github/openrewind/plugins/PluginPackagesModule.kt)

存储服务以 `pluginId`划分键名，缺少键时使用调用方给出的初值，解析与写入错误向调用方传播。该命名空间约束数据归属，不是受信任插件之间的安全隔离。普通卸载删除安装记录，保留插件存储和其它插件持有的曲目引用。若需删除业务数据，应由数据拥有者提供明确操作。

倒带界面的存储适配在读取结束时再次检查所属实例。网易云和 QQ 音乐分别保存账号展示资料、歌单和收藏。首次初始化时从 v3 倒带界面存储读取本平台的数据，并写入本平台的命名空间。此后读取该音源的记录。账号会话沿用原有位置。停用音源会等待已开始的写入结束，尚在队列中的操作会被拒绝。[账号存储](../plugins/shared/catalog-ui/accounts.ts) · [迁移与停用回归](../src/runtime/rewindStorage.test.ts)

歌单编辑串行执行，写入成功后才发布新的内存快照；写入失败保留旧快照并向调用方报告，后续编辑可以重试。插件停止后拒绝新编辑，并等待已经接受的写入完成。完成的写入不会因插件停止而回滚。[歌单持久化](../plugins/playlists/index.ts) · [写入失败与停用回归](../src/runtime/ui.test.tsx)

## 界面反馈与验收边界

界面通过数据和命令连接服务，React 组件管理输入、展开状态等本地交互。异步操作在所属控件反馈等待与失败，避免重复提交。页面离开或当前歌曲切换后，旧请求不能覆盖当前反馈。动画必须可中断，遵循系统减少动态效果设置；动画完成不代表网络、播放或持久化已经完成。

运行时、音乐服务和 UI 的 Jest 回归使用真实 Cordis；UI 回归通过 React 渲染验证上下文归属、实际卸载及歌单写入时序。SDK 的 Node 回归验证独立 TSX 包、共享模块和签名产物。这些检查覆盖 JS 与打包边界，网络、存储和原生 mock 不能证明设备上已经完成安装、持久化或音频播放。[运行时回归](../src/runtime/PluginRuntime.test.ts) · [音乐回归](../src/runtime/music.test.ts) · [UI 回归](../src/runtime/ui.test.tsx) · [SDK 回归](../packages/plugin-sdk/pack-plugin.test.mjs)

设备验收应记录构建提交、插件组合和实际操作，分别核对安装、启动、前后台播放、系统媒体指令、URI 授权及作用域释放。当前续测归[问题清单](tasks.md)；[旧音源双路径](validation-history.md#2026-11-21--api-24-音源双路径)、[旧官方插件与 MIDI 引擎](validation-history.md#2026-11-21--官方插件与独立-midi-引擎)、[旧页面扩展基线](validation-history.md#2026-11-22--独立页面扩展与原生播放基线)保留为历史记录，不作为当前完整插件组合的验收结果。
