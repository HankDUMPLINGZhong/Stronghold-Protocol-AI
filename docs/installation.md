# 安装、共存和升级

仅房主需要安装。Windows：关闭游戏服务，解压对应 ZIP，把插件文件夹放到游戏根目录或便携版启动脚本旁，双击“安装插件.bat”。完成后重启服务并刷新浏览器。

## Linux 安装

准备 Node.js 22 或更高版本，先用 `node --version` 确认。游戏本体应已完成安装，并属于[已验证的宿主版本](../compatibility.json)。安装、升级和卸载前，先停止对应的游戏服务；脚本不会替你停止或重启服务。

1. 下载所需 AI 的发行 ZIP 并解压，进入包含 `install.mjs`、`addon.json` 的插件文件夹。
2. 当前版本随包附带 `install-linux.sh`；旧版本可将仓库根目录的 [install-linux.sh](../install-linux.sh) 下载到该文件夹。历史附件保持不变。
3. 以运行游戏且有权写入游戏目录的用户执行，替换实际路径：

```sh
sh ./install-linux.sh --game "/srv/Stronghold-Protocol"
```

无需 `chmod`，也无需以 root 运行。脚本使用游戏目录或其上一级的 `node/bin/node`、`node/node`，其次查找 PATH 中的 `node`；都必须满足 Node.js 22+。可用 `NODE_BIN="/opt/node/bin/node" sh ./install-linux.sh --game "/srv/Stronghold-Protocol"` 明确指定可执行文件。

游戏路径可以包含空格、中文，也可以指向包含 `app/` 的便携包外层目录。插件文件夹若已放在游戏目录或启动脚本旁，可执行 `sh ./install-linux.sh` 自动查找；有多个游戏副本时建议使用 `--game` 明确指定。成功后，从安装目标目录按原方式启动游戏服务，并刷新浏览器添加精英干员。

检查、直接升级、卸载当前这一款插件：

```sh
sh ./install-linux.sh --mode check --game "/srv/Stronghold-Protocol"
sh ./install-linux.sh --mode install --game "/srv/Stronghold-Protocol"
sh ./install-linux.sh --mode uninstall --game "/srv/Stronghold-Protocol"
```

升级使用新版插件文件夹执行 `install`，其他已安装 AI 和兼容公共模块会保留。`check` 只校验，不修改游戏。脚本沿用原安装器的兼容、完整性及回滚检查，报错时不绕过校验。卸载也应使用对应插件的原解压文件夹；保留游戏中的 `.ai-addons/install.json` 恢复记录。

没有脚本时，也可以在插件文件夹直接执行：

```sh
node ./install.mjs check "/srv/Stronghold-Protocol"
node ./install.mjs install "/srv/Stronghold-Protocol"
node ./install.mjs uninstall "/srv/Stronghold-Protocol"
```

这些直接调用 Node 的命令应指向实际包含 `server/`、`shared/`、`package.json` 的游戏目录，便携包通常为 `app/`。

若下载的是整个源码仓库，在仓库根目录显式选择 AI；三款独立执行，可任意顺序安装：

```sh
sh ./install-linux.sh --addon arturia --game "/srv/Stronghold-Protocol"
sh ./install-linux.sh --addon lavinia --game "/srv/Stronghold-Protocol"
sh ./install-linux.sh --addon zumama --game "/srv/Stronghold-Protocol"
```

源码入口也接受 `--mode check`、`--mode uninstall`。参数说明见 `sh ./install-linux.sh --help`。脚本不联网，不自动下载 Node.js 或游戏，不修改系统服务。

## 当前版本

图图 v0.3.1、拉维妮娅 v0.3.1、祖玛玛 v0.2.1 均使用共用管理器，可任意顺序安装。升级或卸载一款会保留其他款；原有旧版安装记录可自动接入。每款仍有 `addons/<名字>/` 下的双击入口。

安装记录位于 `.ai-addons/install.json`。安装器先校验全部路径与文件，再提交事务；失败时回滚，意外中断时用同一安装器重试恢复。手改文件、版本降级、同版本不同内容或不兼容底层会拒绝覆盖。不要删除恢复记录强行安装。移除最后一款时恢复宿主原文件字节。

更新游戏前先卸载插件，更新完成后重新安装。只升级插件时直接使用新版安装器，无需先卸载其他 AI。

## 宿主与策略

支持原上游 v0.3.3 的默认「第二期下半」，其他官方规则版本不开放精英入口，并保留既有上游与扩展分支支持，精确提交见[兼容记录](../compatibility.json)。图图保留2026-10-27基线，祖玛玛与拉维妮娅采用2026-10-29最新登记；v0.3.3 实战测试验证接口可运行，不作为新上游胜率报告。

精英选策略顺序为图图、拉维妮娅、祖玛玛，其后玩家保留原相对顺序；各自策略预留给对应精英。扩展分支在各卡池组内分别处理，其他组仍可选择同一策略。普通 AI 保留宿主原有或明确选定的实现。

三款均接入共用安全计算API 1／1.1.0。伤害预估调用宿主公开结算接口，不替换游戏规则或结算代码。

## 历史独立包

仅使用图图 v0.2.4、拉维妮娅 v0.2.0 及更早独立包、且未安装祖玛玛时，仍按原说明：图图先装，拉维妮娅后装，卸载图图前先卸载拉维妮娅。这些历史包不能用于 v0.3.3，请下载当前补丁版。已有祖玛玛 v0.1.0 共用记录也可直接升级。历史源码、附件及标签保持不变。

## 排查

确认运行服务的目录就是安装目录，再完全重启服务。仅关闭网页或重建房间不能重载 Node 模块。出现锚点不匹配时不要手工删除校验：提供插件版本、宿主版本／提交和完整报错，以便验证接口。
