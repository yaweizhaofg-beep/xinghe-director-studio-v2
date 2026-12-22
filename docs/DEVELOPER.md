# 技术交接 · 3D 导演台 Demo

本仓库是交互验证原型。交接基线是与本机一致的八种骨骼 GLB 人物。场景编辑和分镜预演可直接用静态页面运行。AI 对话需要配置文本模型，接入方式见 [服务说明](../server/README.md)。

## 启动和发布

在仓库根目录运行 `python3 -m http.server 8000`，访问 [编辑器](http://localhost:8000/) 或 [使用说明](http://localhost:8000/guide/)。必须从根目录服务，因为编辑器跨目录引用 Three.js 和道具。GitHub Pages 从 main 分支根目录发布；修改入口脚本后注意 HTML 和模块 URL 的缓存版本。

## 从哪里读代码

| 文件 | 职责 |
|---|---|
| index.html、director-studio/ui/ | DOM 控件、布局、主题和本地图标 |
| director-studio/studio.js | 交互入口。mount 创建场景对象，updateScene 按时间求姿势与机位，frame 渲染导演和拍摄视角；tracks 绘制轨道，restore 导入工程 |
| director-studio/scene/scene.js、director-studio/models/ | 三维场景、角色骨骼、姿势预设与路径采样；人物从同站 GLB 加载 |
| director-studio/timeline/sequence.js | 片段区间与源动作进度映射。programCamera 按播放时间定位当前机位 |
| director-studio/cinematography.js、shot-editor.js | 预设、分段、机位标签与提示词编排 |
| director-studio/scene/shot-preview.js、move-demo.js | 场景与运镜库共用的机位采样、独立悬停预览 |
| director-studio/dialogue.js、xinghe-text.js | 右侧对话记录、模型选择与请求处理 |
| director-studio/scene/collision.js | 骨骼胶囊、道具包围盒、地面与移动过程检测 |
| director-studio/scene/props.js、vendor/three/ | 道具与 Three.js 运行库。该目录是公开编辑器的运行依赖 |

## 数据和输出

工程 JSON 保存对象 ID、类型、姿势、变换、路径、机位、片段和列表排序。运行时 visual、tag 不序列化。动作与路线的时间单位为秒；片段 start、length 定位时间，from、to 定位源动作区间。自动保存使用 localStorage；截图与录像用 IndexedDB 单独保存。输出取自机位画布，编辑标签、操控杆和网格不应出现在成片。

新机位片段使用 cut 标记参与切换，剪辑点归下一段，结束后保持最后一个机位。旧工程中未标记的机位片段沿用原有预览逻辑。

## 发布前回归用例

在根目录运行 `node tests/cinematography.mjs`、`node tests/commands.mjs`、`node tests/layout.mjs`、`node tests/director-api.mjs`。浏览器中按使用说明核对多机位切换、倒拖播放头、导出重开和收起对话后的未读提示。

1. 新开浏览器配置，确认默认三人出现。换体型、转头、拖手脚，确认选中人物变化。
2. 按使用说明制作 4 秒动作与推镜。分割动作、挪动后半段、改颜色，再撤销；检查分割点动作衔接和机位预览。
3. 画一条绕开椅子的路线，再测试穿过椅子的路线，观察阻挡与回退。上下交换两个人物，核对列表和轨道同步。
4. 保存 JSON、刷新、重新导入，对照动作、备注、排序和时长。分别下载截图和视频，核对画幅、时长及编辑控件是否被排除。
5. 在目标客户使用的浏览器验证 WebGL、MediaRecorder、长时间录制、窄屏和存储配额。在同一浏览器来源下测试旧工程导入。

## 从 Demo 到正式产品

- 现有动作是从站姿进入预设并还原；复杂连续表演需要姿势关键帧与插值设计。
- 碰撞是近似体积检测。把极端体型、坐卧、快速跨越障碍作为回归样例，明确可接受误差。
- 本地数据没有云端备份或多人协作。正式交付前补工程格式版本、迁移、导入失败处理和存储恢复测试。
- 模型来源及校验值见 director-studio/models/SOURCES.json。新增模型须核对网页分发和成片使用范围。保留仓库内 Three.js 与 Lucide 第三方声明。

## 人物调姿的验证边界

抬臂涉及胸锁、肩锁及盂肱等多个关节。实现以模型休息姿势和胸部方向为参考，限制多轴组合，并用小步轴向搜索响应手脚拖动。后伸范围和锁骨补偿为动画调参，不是临床测量值；成人研究也不能验证儿童或夸张比例角色。研究背景见 [Ludewig 等：多平面抬臂时肩复合体运动](https://pubmed.ncbi.nlm.nih.gov/19181982/)。

回归时分别测试两侧手腕，从胸前拖向身后再回到胸前，然后将人物水平旋转 80° 后重试。按体型检查抱臂、碰撞回退以及每段动作的中间帧。骨骼角度、碰撞代理和最终皮肤外观需要分别验证。

## 石桥双人预演的排查与回归

[单机位示例](../director-studio/examples/石桥单机位对打.txt)也是自动化测试的输入。排查时先看时间轴有没有「接近对手」，再看碰撞时间和构件名。只验证提示词解析无法发现地形问题。

| 现象 | 处理位置 | 验收条件 |
| --- | --- | --- |
| 两人在原地隔空出拳 | `timeline/approach.js` 在第一镜内安排接近，后续镜头时间不变 | 两名标准比例角色从 12 米缩短至约 1.18 米，保留手绘路线 |
| 低于世界零点就回退 | `scene/collision.js` 只在实际检测到支撑面时允许负高度 | 负高度桥面能站立，真正穿地仍拦截 |
| 上台阶时脚先碰桥面 | `scene/backdrop-collision.js` 按水平网格缓存可站立三角面，采样脚跟和脚尖附近高度 | 自动接近路线跨越石板接缝和小台阶，保留墙体和栏杆检测 |
| 预演重复计算 | `studio.js` 跳过隐藏预览和碰撞中间帧的相机更新，`scene/skin.js` 只计算影响足底的顶点 | 中间帧与完整姿态的支撑高度一致，截图、录制仍渲染完整画面 |

在仓库根目录用 Node.js 24 运行以下命令。默认测试用代码生成台阶，不依赖外部模型。

```sh
node tests/approach.mjs
node tests/bridge-duel.mjs
node tests/backdrop-collision.mjs
node tests/combat-collision.mjs
```

有真实 GLB 时可运行 `SAVED=1 node tests/bridge-duel.mjs /path/to/bridge.glb`，模拟旧版路线的起始高度。模型需以桥顶中心为原点，桥面沿 X 轴。测试按每秒 60 次采样 15 秒，不代表浏览器实时帧率。

本轮在 Chrome 已保存的小红、小蓝工程上从头播放至 15.0 秒，越过原先 0.03 秒和 0.18 秒的拦截点。该结果仅覆盖已测场景。自动接近按直线规划，不能替代跨层寻路。过肩摔尚无专门的双人动作。
