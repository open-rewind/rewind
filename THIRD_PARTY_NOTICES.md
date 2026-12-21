# 第三方声明

第三方材料保留原有版权与许可证。原创贡献的授权约定见[贡献指南](CONTRIBUTING.md#贡献授权与版权)。

应用依赖的初次核查基线为 2026-11-16，依据为仓库文件、已安装直接 JS 运行依赖的许可声明及相关 Android 依赖的 POM 与源码。插件 SDK、运行库和独立 MIDI 引擎的材料另列于下文。当前记录未覆盖全部传递依赖，版本以 [package.json](package.json)、[锁文件](pnpm-lock.yaml)和各 Android 模块的实际构建解析结果为准。

## 上游代码与资源

| 材料                           | 来源与当前状态                                                                                                                                              |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 从原发布包恢复的应用代码及资源 | 上游为 [KusStar/rewind-apks](https://github.com/KusStar/rewind-apks)。核对时公开仓库未见明确允许恢复、修改及按 GPL 再分发的许可；需取得相关权利人的授权依据 |
| 应用图标、图片与动画           | 包括 `plugins/shared/rewind-ui/assets/`、`android/app/src/main/res/` 中沿用的材料。原发布包本身不能证明这些材料可以再许可，需逐项确认来源与适用许可         |
| 网易云与 QQ 音乐标识           | `plugins/netease/ui/netease.png`、`plugins/qqmusic/ui/qqmusic.png` 涉及第三方标识，需确认图片使用依据及适用的品牌规则；项目 GPL 声明不授予第三方商标权      |

仍沿用材料的授权与来源问题尚待解决。DCO 签署、本仓库的许可证文件和元数据不能替代上游授权，也不能追溯证明已有贡献已获许可。

## Apple Music 图标

`plugins/apple-music/ui/apple-music.png` 由 Apple 提供的[彩色图标包](https://apple.co/am-icon-2020)中的 `Apple_Music_Icon_RGB_sm_073120.svg` 转为 PNG，用于标识 Apple Music 音源。图标和商标权利归 Apple Inc. 所有，使用须遵守 [Apple Music 标识指南](https://marketing.services.apple/apple-music-identity-guidelines)。

## 歌词解析

[Gondola Kit](https://github.com/gondola-lyrics/kit-node) 0.8.1 和 [Gondola Model](https://github.com/gondola-lyrics/model) 2.1.0 由 folltoshe 开发，两包随附相同的 [MIT 许可](LICENSES/Gondola.txt)。

词幕输出使用 [Lyricon API](https://github.com/tomakino/lyricon-api) 的 provider、contract 和 model 0.1.85，版权归 Proify 和 Tomakino，采用 [Apache-2.0 许可](LICENSES/Apache-2.0.txt)。[Provider 发布信息](https://repo.maven.apache.org/maven2/io/github/proify/lyricon/provider/0.1.85/provider-0.1.85.pom)

## 用户网站

`website/` 中沿用的 Nextra 配置、主题、图标与文档来自 [KusStar/rewind-docs 的迁移基线](https://github.com/KusStar/rewind-docs/tree/087b74b2f0293812dbdb67f7fd40f8e59f5ac3d7)。上游版权归 KusStar，MIT 许可正文及署名见 [website/LICENSE](website/LICENSE)。

## Gradle Wrapper 与 React Native 模板

`android/gradlew` 与 Gradle Wrapper 保留 Gradle 作者的 Apache-2.0 声明，完整正文见 [LICENSES/Apache-2.0.txt](LICENSES/Apache-2.0.txt)。Gradle 源码与版权资料见 [Gradle](https://github.com/gradle/gradle)。

`android/gradlew.bat` 还保留 React Native 模板的 Meta MIT 声明。其文件头所述根目录 MIT 许可证来自原模板，相关正文保留如下；本项目根目录 [LICENSE](LICENSE) 为 GPLv3，不替代该模板许可。来源见 [React Native](https://github.com/facebook/react-native)。

```text
MIT License

Copyright (c) Meta Platforms, Inc. and affiliates.

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 依赖许可

底部导航使用 `@react-navigation/bottom-tabs`，版权归 React Navigation Contributors，采用 MIT 许可。[许可证正文](LICENSES/ReactNavigation.txt)

播放器手势使用 Gesture Handler、Reanimated 和 Worklets，均采用 MIT 许可。前两者的随包许可文本相同。[Gesture Handler 与 Reanimated 许可](LICENSES/SoftwareMansionGestures.txt) · [Worklets 许可](LICENSES/ReactNativeWorklets.txt)

专辑资料使用 `@nodable/entities` 3.1.0 解码 HTML 实体，版权归 Nodable，采用 MIT 许可。[对应版本源码](https://github.com/nodable/val-parsers/tree/ac48e7ea591da372be023a481875c747535812b3/Entity) · [许可证正文](LICENSES/Nodable.txt)

Android 构建从锁定的 `react-native-vector-icons` 包取用 Material Design Icons 字体。Pictogrammers 以 Apache-2.0 分发字体，品牌标识另适用相应权利声明。[上游许可](https://pictogrammers.com/docs/general/license/)与[许可正文](LICENSES/Apache-2.0.txt)。

依赖保持各自许可。下表保存 2026-11-16 的 JS 依赖核查结果，表中项目随倒带界面恢复。当时其余直接 JS 运行依赖的 `package.json` 均声明 MIT；包内字体、图片、原生依赖与其它第三方组件的许可仍须分别核实。当前依赖清单以 [package.json](package.json)为准。

| 2026-11-16 的直接 JS 运行依赖                                                                                                                                        | 当时的许可声明                        |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| [lottie-react-native](https://github.com/lottie-react-native/lottie-react-native)                                                                                    | Apache-2.0                            |
| [react-native-popup-menu](https://github.com/instea/react-native-popup-menu)、[react-native-touchable-scale](https://github.com/kohver/react-native-touchable-scale) | ISC                                   |
| [spark-md5](https://github.com/satazor/js-spark-md5)                                                                                                                 | `WTFPL OR MIT`；本项目当时按 MIT 使用 |

开发检查工具 [Oxlint 与 Oxfmt](https://github.com/oxc-project/oxc) 使用 MIT 许可，已核对安装包内的 `LICENSE`；两者作为开发依赖使用。

完整插件打包器使用 [TypeScript](https://github.com/microsoft/TypeScript)（Apache-2.0）解析静态清单，[esbuild](https://github.com/evanw/esbuild)（MIT）打包入口与纯 JS 依赖，[Babel](https://github.com/babel/babel)（MIT）的 `@babel/core` 和 `@babel/plugin-transform-block-scoping` 转换块级绑定。Babel 许可已核对安装包内的 `LICENSE`。构建与运行边界见[架构约束](docs/architecture.md#工程边界)。

完整插件系统使用 [Cordis core](https://github.com/cordiverse/cordis/tree/bc9fae7a92de7f74417e54eaf3decdecf71f937a/packages/core)。Cordis、Cosmokit 和 Standard Schema 采用 MIT，许可正文分别见 [Cordis](LICENSES/Cordis.txt)、[Cosmokit](LICENSES/Cosmokit.txt)及 [Standard Schema](LICENSES/StandardSchema.txt)。Cordis 发布包的许可正文取自对应源码提交，另两份取自锁定的 npm 包。

独立 MIDI 引擎引入 Media3 MIDI 解码模块，其 POM 列出 JSyn 运行时依赖。此次核对的两个组件 POM 均声明 Apache-2.0。构建来源见[引擎依赖](plugins/midi-engine/android/build.gradle)和[对应的 JSyn 源码](https://github.com/philburk/jsyn/tree/3f6b44b853bccc0d2e3027104d575fcc5ccb6d4e)。

宿主的 [Android 依赖](android/app/build.gradle)及已核对的发布材料如下。

| Android 依赖                                | 许可与证据                                                                                                                                                     |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| React Native、Hermes                        | MIT；源码见 [React Native](https://github.com/facebook/react-native) 与 [Hermes](https://github.com/facebook/hermes)，仍需保留实际产物附带的第三方声明         |
| AndroidX Core SplashScreen、Palette、Media3 | Apache-2.0；对应版本 POM 声明，源码见 [AndroidX](https://android.googlesource.com/platform/frameworks/support/) 与 [Media3](https://github.com/androidx/media) |

通用音频标签与评论分词桥使用以下依赖，许可核查结果如下。

| Android 依赖         | 许可与证据                                                                                                                                                                    |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| HanLP portable 1.8.6 | POM 声明 Apache-2.0，源码见 [HanLP](https://github.com/hankcs/HanLP/tree/1.x)。当时打包字典与数据的来源及许可未完成核实                                                       |
| jaudiotagger 3.0.1   | POM 声明 LGPL；[3.0.1 源码包](https://repo.maven.apache.org/maven2/net/jthink/jaudiotagger/3.0.1/jaudiotagger-3.0.1-sources.jar) 中 `AudioFileIO.java` 声明 LGPL-2.1-or-later |

核查 JS 依赖时，查阅已安装包的 `LICENSE`、`NOTICE` 与版权声明。核查 Android 依赖时，查阅实际解析的 POM、JAR/AAR 和对应源码。分发要求见[贡献指南](CONTRIBUTING.md#对外分发)。

## 许可证文本来源

- 根目录 [LICENSE](LICENSE) 原样采用 [GNU GPLv3 英文正文](https://www.gnu.org/licenses/gpl-3.0.txt)。正文末尾的应用示例包含“or later”。项目的许可选择见[贡献授权与版权](CONTRIBUTING.md#贡献授权与版权)。
- [LICENSES/Apache-2.0.txt](LICENSES/Apache-2.0.txt) 原样采用 [Apache 官方正文](https://www.apache.org/licenses/LICENSE-2.0.txt)。
- [DCO](DCO) 采用 [Developer Certificate of Origin 1.1](https://developercertificate.org/)，保留原版权及文本。
