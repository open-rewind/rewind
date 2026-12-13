# 回听

<p align="center">
  <img src="android/app/src/main/res/mipmap-xhdpi/ic_launcher.png" alt="回听图标">
</p>

本项目以倒带 v3.5.0 Android 发布包为基础重建。应用逻辑已整理为 TypeScript/TSX 与 ESM 源码，保留自有 Android 原生能力，供二次开发使用。

回听 OpenRewind 是基于 Cordis 的 Android 音乐播放器，预装本地音乐、网易云音乐和 QQ 音乐三个音源。应用统一提供搜索、播放队列和资料库，歌单按来源管理。音源负责平台授权、目录和特色功能。

底栏提供首页、资料库和搜索。首页可直接播放歌单、继续收听或浏览推荐。资料库可按分类与来源筛选收藏。「喜爱歌曲」汇集各来源的喜欢歌曲，保留曲目的原始来源。遇到播放授权或试听限制时，可在播放条打开「换源播放」。首页右上角打开「音源与设置」，可查看音源账号、进入设备曲库或管理插件。[操作指南](website/pages/tutorial.mdx)

项目尚未发布首个稳定版。当前插件接口和数据格式可发生破坏性变更，旧开发版的数据与插件不自动迁移。当前功能以[默认插件组合](plugins/composition.json)和[操作指南](https://open-rewind.github.io/tutorial/)为准。

上游仓库与源码来源见 [KusStar/rewind-apks](https://github.com/KusStar/rewind-apks)。

用户网站源自 [KusStar/rewind-docs](https://github.com/KusStar/rewind-docs)，提供[操作指南](https://open-rewind.github.io/tutorial/)和[常见问题](https://open-rewind.github.io/questions/)。[网站主页](https://open-rewind.github.io/)

[倒带公告牌](https://t.me/Rewind_News) · [倒带反馈群](https://t.me/Rewind_Group)

## 快速开始

回听源码在 `android` 分支。首次检出时运行 `git clone -b android https://github.com/open-rewind/rewind.git`。

先按[开发指南](docs/development.md#android-应用)准备 Node.js、pnpm、JDK 和 Android SDK。以下命令在仓库根目录执行。

启动模拟器，或连接已授权 USB 调试的设备。执行 `adb devices`，确认目标设备状态为 `device`。更新设备上已有的回听时，先核对[覆盖安装与签名](docs/development.md#覆盖安装与签名)。

在第一个终端安装依赖并启动 Metro。

```sh
pnpm install --frozen-lockfile
pnpm start
```

保持 Metro 运行，在第二个终端构建、安装并打开应用。

```sh
pnpm android --no-packager
```

## 参与开发

- 调试设备、打独立包或运行检查，见[开发与构建](docs/development.md)。
- 开发插件、调整服务依赖或修改播放行为前，先查[架构约束](docs/architecture.md)。
- 按[贡献指南](CONTRIBUTING.md)向 `android` 分支提交 PR。

## 许可证与贡献

有权授权的原创贡献采用 `GPL-3.0-only`。从原发布包恢复的代码与资源仍有[上游授权待确认](THIRD_PARTY_NOTICES.md#上游代码与资源)。贡献、签署和分发要求见[贡献指南](CONTRIBUTING.md#贡献授权与版权)。
