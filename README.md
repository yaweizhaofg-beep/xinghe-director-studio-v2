# 星核耀火 · 3D 导演台

浏览器中的 3D 场景与动作参考编辑器。可以摆放人物和道具、拖动关节、绘制路线、编排动作和机位、导出截图与参考视频。

## Windows 启动

双击「启动空间导演台.cmd」，浏览器会打开 http://127.0.0.1:8764/ 。使用期间保留命令窗口，关闭窗口即可停止服务。启动器优先使用 Codex 自带的 Python，也可以使用 PATH 中的 Python 3。未安装 Blender 时仍可使用网页编辑器。若 Blender 安装在自定义目录，可用环境变量 BLENDER_BIN 指向 blender.exe。

换电脑时，先在原电脑点击「保存工程」导出文件，再在新电脑点击「打开工程文件」。浏览器本地工程不会随 Git 仓库同步。

## 双机位武打预演

在场景中准备「机位1」「机位2」「角色A」「角色B」，选择开阔场地。点「示例」里的「双机位武打 · 俯拍与环绕」填入[完整提示词](director-studio/examples/双机位俯拍提示词.txt)，发送后点「写入多机位并预演」。每段的动作时间从 0 秒重新计算。

| 时间 | 机位 | 动作与运镜 |
| --- | --- | --- |
| 0–4 秒 | 机位1 | 高位俯拍推进，横移跟随侧踢 |
| 4–8 秒 | 机位2 | 低位环绕俯身回旋踢，斜向推近肘击 |
| 8–12 秒 | 机位1 | 俯拍扫腿和腾空动作，升高拉远 |

右键「机位视角」可切换机位，右键动作片段可调速。更多用法见[人物动作提示词](docs/人物动作提示词.md)。

## Blender 4.5 联动

[安装和使用](https://yaweizhaofg-beep.github.io/xinghe-director-studio-v2/guide/#blender) · [插件 ZIP](blender/xinghe-stage.zip)

macOS 可以双击「启动空间导演台.command」，浏览器打开后可以关闭终端。要在登录 Mac 后自动运行，可在仓库根目录执行一次 `/usr/bin/python3 -B server/mac_services.py login`。两个仅本机可访问的服务由当前用户的 launchd 管理。运行副本位于 `~/Library/Application Support/XingheDirector/runtime`。更新源代码后重新执行上述命令同步并重启服务。双击「停止空间导演台.command」可停止服务并取消登录启动，不清除浏览器内的工程。

手动启动时，在仓库根目录的两个终端分别运行 `python3 -m http.server 8764 --bind 127.0.0.1` 和 `python3 blender/bridge.py`。用浏览器打开 http://127.0.0.1:8764/ ，选择文本模型，点「＋ → Blender 白模场景」描述空间。联动服务只在回环地址 8765 监听，只接受本地 8764 页面的请求。默认查找 PATH 中的 blender 或 macOS 的 Blender.app，可用环境变量 BLENDER_BIN 指定完整路径。不要把此服务暴露到公网。

无需密钥即可点「＋ → 江南石拱桥示例」，改桥宽后生成。示例读取 [搭建单](director-studio/examples/jiangnan.json)，重新生成会替换当前布景。接入模型后可以说「把望月桥加宽到 5 米」，通过局部参数更新保留其他结构。模型可以组合路径扫掠、路径阵列、剖面旋转、多边形拉伸及多截面放样。Blender 插件支持选中参数对象修改属性后重建。

在仓库根目录运行 `blender -b --factory-startup --disable-autoexec --python-exit-code 1 --python tests/jiangnan.py -- ../outputs --preview` 可复测桥洞净空、桥顶标高、桥宽重建并导出工程、GLB 与渲染图。使用独立输出目录以免覆盖同名文件。

在线部署可用文件夹联动。在 Blender 4.5 中安装 1.2.2 版插件，网页和插件选择相同的专用目录。插件更新后从仓库根目录运行 `cd blender && zip -X xinghe-stage.zip xinghe_stage/__init__.py xinghe_stage/freeform.py xinghe_stage/parametric.py`。每个文件夹同时供一个网页和一个 Blender 工程使用。AI 搭建单使用 freeform 类型，最多 100 组基础构件（展开后 320 件）和 64 组参数操作，另有几何复杂度限制。插件只执行内置几何操作。模型不会提供可执行代码。旧版三种模板的搭建单仍然兼容。

## 2.0 入口

- 新工程默认打开 Blender 车站大厅。左侧「场景」可替换或移除 GLB。预演时会检测人物与场景的碰撞，遇到阻挡时请调整站位或路线。
- 点「选模型」，输入星核员工 Key，刷新文本模型并选择线路和模型，点「保存并启用」。发送后右侧自动展开对话，显示回复和执行结果。点右上角「AI 对话」、对话栏双箭头或按 Esc 可收起，本页记录会保留。收起期间收到新消息会显示橙点。取消勾选「直接执行 AI 操作」可改为先确认。发送时会提交场景摘要和近期对话，按星核积分计费。密钥与对话记录仅在当前页面使用，刷新后清除。未选择模型时仍可编排和预演分镜。 [技术接入说明](server/README.md)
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

## 白模与画布搭建

- 用 Blender 搭建带拱窗的咖啡馆白模，左边吧台，后方是通向夹层的楼梯。可继续输入「把楼梯移到右边」。
- scene/clay.js 在渲染时仅临时替换布景和道具表面，人物保留原色，保留原材质、操作手柄及路线。导出走同一次机位渲染。预演中途暂停可录制该时间区间，按当前工程重播，不缓存旧视频帧。
- 时间轴动作的关节微调存入片段 pose。回归测试使用 node tests/layout.mjs、node tests/commands.mjs、node tests/cinematography.mjs 与 node tests/director-api.mjs。

## 分镜提示词与 3D 预演

以下示例在第 5 秒切换机位。

`@机位1@弧形环绕@5s，接着@机位2@缓慢推进@3s`

先从「机位」取当前视角创建机位2，或点分段中的绿色机位标签新建。发送后点「写入多机位并预演」。0–5 秒从机位1环绕，第 5 秒硬切机位2并推进至第 8 秒。拖动播放头、重新播放和录制都读取同一条剪辑顺序。空档与末帧保持上一台机位。时间旁的绿色名称指示当前出画机位，编辑选中对象不跟随切换。把任何已编排的机位载入对话框可一起编辑跨机位片段。

光效列表用同一人物的 12 张 AI 样片做对照，悬停放大。运镜列表有 13 种预设，悬停或键盘聚焦会循环演示独立的三维场景，移开停止。点击卡片直接引用到当前编辑的整段或分段，预览不会改变工程。样片用于比较布光风格，实际场景的受光效果取决于站位、材质与遮挡。

- 选中机位，从左侧「运镜」或对话框「＋」进入预设库。连续点选可在同一机位依次追加运镜，默认每段 5 秒。点绿色机位标签只切换该段机位，也可以选「＋ 取当前视角新建机位」，点蓝色运镜标签替换当前段，点紫色时长修改秒数，后段会同步顺延或前移。整段光效可用分段光效覆盖。
- 可以直接输入 `@机位1@弧形环绕@5s @机位1@缓慢推进@3s`。每组的秒数表示持续时间，前一段在 0–5 秒环绕，后一段在 5–8 秒推进。每段至少 0.2 秒。需要留空时可用分段起止秒或下方示例，Shift + Enter 换行。
- 点「移动机位」可调整起点。发送后点「写入机位1并预演」，在对应机位上应用运镜。原有路径和关键帧继续生效。重叠运镜将提示是否替换完整片段。本地模式在浏览器生成提示词。启用 AI 后，组成的分镜会交给配置的文本模型润色，按原模型计费。预演使用本地分镜，文字描述不自动生成人物动作或视频。
- 在时间轴选中运镜，修改片段时长可同步移动后段。选中机位，在属性中点「载入分镜到对话框」可继续编排。灯光用场景中的主光、环境光和轮廓光近似。预演执行已选或识别到的运镜，未识别且没有整段预设时保持固定机位。自由描述的速度、细节和停顿保留在提示词里。需要精确停顿可单独加一段「固定镜头」。

```text
0秒—2.5秒 画面：伦勃朗光，角色A缓缓抬头，运镜：缓慢推进
2.5–5秒 画面：窗边柔光，角色B进入前景，运镜：向左横移
5–6秒 画面：两人对视，运镜：固定镜头
```

光效与运镜的分类、起止构图和光源描述参考 BytePlus-SA Ark Director 的 [灯光预设](https://github.com/byteplus-sa/ark-director/tree/main/.agents/skills/seedance-lighting-presets) 和 [摄影机预设](https://github.com/byteplus-sa/ark-director/tree/main/.agents/skills/seedance-camera-presets)。中文提示词与场景预演在本项目实现，运行无需访问 GitHub。
