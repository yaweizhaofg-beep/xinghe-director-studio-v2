# 星核耀火 · 3D 导演台

浏览器中的 3D 场景与动作参考编辑器。可以摆放人物和道具、拖动关节、绘制路线、编排动作和机位、导出截图与参考视频。

## Blender 4.5 联动

[安装和使用](https://yaweizhaofg-beep.github.io/xinghe-director-studio-v2/guide/#blender) · [插件 ZIP](blender/xinghe-stage.zip)

网页端见 `director-studio/scene/blender.js`，插件源码在 `blender/xinghe_stage/__init__.py`。更新插件后从仓库根目录运行 `cd blender && zip -X xinghe-stage.zip xinghe_stage/__init__.py`。ZIP 内保留插件目录。联动通过用户指定的本机文件夹交换参数与 GLB。搭建单仅接受 station、office、palace，宽 12–60 米、深 14–80 米、2–10 排。使用固定请求文件，每个文件夹同时供一个网页和一个 Blender 工程使用。

## 2.0 入口

- 新工程默认打开 Blender 车站大厅。左侧「场景」可替换或移除 GLB。场景作为静态布景，路线仍按水平地面计算，导入建筑未参与避障。
- 点「指令」查看可离线解析的句式。点「对话 → 模型设置」配置支持浏览器跨域的 Chat Completions 兼容接口。建议使用带限额的代理。模型仅提出单条指令，用户确认后由本地解析器执行。
- 图层下可保存场景快照。工程、快照、素材与 1.0 分开存储。跨设备请导出 JSON，并另带自定义 GLB 和素材。
- 代码入口见 director-studio/studio.js，指令解析见 commands.js，对话适配见 dialogue.js，场景存取见 scene/backdrop.js。models/station.glb 为 Blender 4.5 制作的项目示例。

## 使用

运行 `python3 -m http.server 8000`，在桌面浏览器打开 http://localhost:8000/ 。工程保存在当前浏览器，也可保存为 JSON 备份。使用「机位视角」预览录制画面。

## 代码导航

| 目录或入口 | 内容 |
|---|---|
| index.html、director-studio/studio.js | 编辑器页面和交互入口 |
| director-studio/scene/ | 场景、人物骨骼与关节限位、道具、碰撞 |
| director-studio/timeline/ | 动作、路径和运镜的时间计算 |
| director-studio/ui/ | 样式与图标 |
| vendor/ | Three.js 运行库和第三方许可 |
| guide/ | 面向使用者的图文说明 |
| docs/ | 面向开发者的交接和验收说明 |

## Demo 交接

- [打开可视化导演台](https://yaweizhaofg-beep.github.io/xinghe-director-studio-v2/)
- [使用者产品说明（支持打印为 PDF）](https://yaweizhaofg-beep.github.io/xinghe-director-studio-v2/guide/)
- [开发交接：启动、模块、数据、验收与限制](docs/DEVELOPER.md)

人物来源及授权范围见 [模型清单](director-studio/models/SOURCES.json)。
