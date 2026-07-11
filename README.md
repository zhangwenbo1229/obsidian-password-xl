# Password XL

Password XL 是一款以本地 Markdown 文件保存数据的 Obsidian 账密管理插件。它提供网格与表格化列表视图、多文件管理、加密、标签、收藏、拖拽排序、备份以及 CSV/XLSX 导入导出功能。

## 主要功能

- 将账密条目保存在 Vault 内的 Markdown 文件中，可配置多个存储文件、显示名称和默认保存位置。
- 支持网格视图和列表视图；列表列宽、右侧标签栏宽度均可拖拽调整。
- 可按名称、网站、用户名、邮箱、备注、标签、自定义字段、保存路径名称或实际路径搜索。
- 支持带颜色的层级标签、子标签、标签筛选和收藏快捷定位。
- 网格与列表视图均支持拖拽排序；同文件排序会同步写回 Markdown，跨文件拖拽经确认后会移动条目并更新两个文件。
- 新增和编辑条目时可选择保存文件；编辑时切换保存路径会从原文件移除条目并写入目标文件。
- 支持自动隐藏密码、剪贴板定时清除和敏感操作确认。
- 支持定时自动备份、备份数量限制，以及插件设置的 JSON 导入导出。
- 支持账密数据的 CSV、Excel（XLSX）导入与导出。
- 提供简体中文与英文界面。

## 密码加密

启用加密后，Password XL 使用 AES-256-GCM 加密密码字段。新密文通过 PBKDF2-SHA-256（200,000 次迭代）从用户密钥派生加密密钥，并保存格式版本和 KDF 参数；现有紧凑格式仍可读取。Markdown 中采用带 `ENC:` 前缀的紧凑 Base64URL 数据，隐藏时统一显示六个圆点，解锁后可显示或复制明文。

加密密钥只保存在当前会话内存中，不会以明文写入插件设置。插件支持设置、验证、锁定和修改密钥；修改密钥时会重新加密现有密码。请自行妥善保存密钥，密钥丢失后无法恢复加密数据。

> 当前格式不兼容早期 JSON/十六进制加密载荷。升级前如仍使用该早期格式，请先在旧版本中解密或导出数据。

账密条目使用持久化 UUID 标识。旧 Markdown 在首次加载时只会插入隐藏 ID 注释，不会重写现有字段；后续通过插件保存时会使用可无损保存多行备注、冒号和特殊字符的 v2 字段格式。

## 存储与备份

账密存储文件必须位于当前 Vault 内。可在 **设置 → Password XL → 存储** 中添加多个 Markdown 文件，为每个路径设置便于识别的名称，并选择默认保存路径。

自动备份路径支持：

- Vault 内相对路径：桌面端和移动端均可使用。
- Vault 外绝对路径：仅桌面端支持。

移动端不支持 Vault 外绝对备份路径。备份读取和写入均在本地完成。

## 导入与导出

在 **设置 → Password XL → 导入/导出** 中可以：

- 以 JSON 导入或导出插件设置。
- 将账密记录从 CSV 或 XLSX 文件追加到指定存储文件。
- 将所有已配置存储文件中的账密导出为 CSV 或 XLSX。

> CSV/XLSX 账密导出文件包含明文密码。请仅保存到可信位置，使用后及时安全处理；导出加密条目前需要先解锁正确的密钥。

## 安装

### 手动安装

1. 在 Vault 的 `.obsidian/plugins/` 下创建 `password-xl` 文件夹。
2. 将发行包中的 `main.js`、`manifest.json` 和 `styles.css` 复制到该文件夹。
3. 重启 Obsidian，或重新加载插件。
4. 在 **设置 → 第三方插件** 中启用 **Password XL**。

### 从源码构建

需要 Node.js 18 或更高版本，并使用 npm：

```bash
npm install
npm run build
```

构建产物位于项目根目录。开发时可运行 `npm run dev` 启动监听构建；运行 `npm test` 执行回归测试。

本仓库的 `npm run build:deploy` 会在编译成功后执行本地 `deploy.ps1`，把三个插件文件复制到脚本中配置的测试 Vault。该路径仅用于本地开发，请按自己的 Vault 修改脚本后再使用。

## 数据与安全说明

- 插件默认在本地工作，不上传 Vault 内容，也不包含遥测。
- 仅密码字段会被加密；标题、网站、用户名、备注、标签和自定义字段仍以可读 Markdown 保存。
- 对存储文件进行外部编辑前建议先备份，避免格式或并发修改造成数据冲突。

## 开发与发布

```bash
npm run lint
npm test
npm run build
```

Obsidian 加载的发布文件为 `main.js`、`manifest.json` 和 `styles.css`。版本发布时还需同步更新 `manifest.json` 与 `versions.json`。

### GitHub 自动发布

仓库的 GitHub Actions 会在每次 push 和 pull request 时执行版本一致性检查、回归测试与生产构建。发布新版本时：

1. 使用 `npm version patch`、`npm version minor` 或 `npm version major` 更新版本。
2. 确认 `package.json`、`manifest.json` 和 `versions.json` 已提交，且版本一致。
3. 推送提交及 npm 创建的无 `v` 前缀标签，例如 `1.2.6`。

```bash
git push origin HEAD
git push origin 1.2.6
```

标签推送后，发布工作流会运行测试和生产构建，验证标签版本，随后创建正式 GitHub Release，并上传 `main.js`、`manifest.json`、`styles.css`、安装 ZIP、SHA-256 校验文件及构建来源证明。

## License

MIT
