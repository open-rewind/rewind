# 回听 Android 项目约定

- 使用简体中文。开发和提交 PR 以 `android` 为基线。工作前检查 Git 状态，保留已有改动。
- 遵守[贡献指南](CONTRIBUTING.md)、[架构约束](docs/architecture.md)和[开发指南](docs/development.md)。重点核对播放归属、数据迁移、签名和构建要求。
- README 保留上游引用、源码来源、倒带公告牌和反馈群链接。不恢复下载安装地址，不提交 APK/AAB、发布元数据、提取转换工具或临时验证材料。
- 按可审查单元做本地提交，提交前检查暂存 diff。未经明确授权，不推送、发布或重写历史。

## 文档与隐私

- 行为、接口或设计约束变化时按[文档归属](CONTRIBUTING.md#文档维护)同步受影响的说明。使用 [doc-writing](.agents/skills/doc-writing/SKILL.md) 核实事实，按 [prose-standard](.agents/skills/prose-standard/SKILL.md) 和 [trim-cot-leakage](.agents/skills/trim-cot-leakage/SKILL.md) 审查表达。
- 默认不创建任务清单、交接文档、会话摘要、开发日志或验收记录。按[检查与验收](docs/development.md#检查与验收)验证，在会话中说明结果、未覆盖范围和待解决的问题。
- 示例用相对路径、环境变量和占位符。代码、测试、文档和提交信息中避免写入个人路径、设备标识、局域网地址、私人账号数据和无关项目。临时截图、日志和报告放在仓库外。
