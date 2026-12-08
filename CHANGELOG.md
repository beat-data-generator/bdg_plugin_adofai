# Changelog

## 0.4.3

### 新增

- **排版引擎选择**：把 0.4.1-PauseFix-0.4 的「防重叠排版（DP）」并入新版（modern），与 0.4.3 轨道分区排版二选一：
  - `dp`（新版默认）：以默认导出的逐砖弧长为硬约束，用束搜索（宽度 1500）在每拍两个步进符号间全局择优，主砖贴轴 / 贴 15° 栅格 / 少下坠，Twirl 落点由奇偶决策同时确定；采纳前用最终轨迹的长程自交 / 近距对数与默认排版比较，未改善则回退；
  - `track`：保留 0.4.3 的两阶段密度门控 + 按音轨展开；
  - `off`：只做发卡同号 + 闭环镜像。
  DP 与快速跑动 / 外圈多押互斥，且需要自动 Twirl；`legacy` 不生效。
- **弧长归正（水平尾段）**：新增 `arcNormalize` 开关（默认关）。长间隔入口的步长落在 45° 族时，把入口砖与其后所有砖整体旋转 ±45°，在两侧中取更水平（0°/180°）的一侧；内部步长 / 弧长 / Twirl 不变，入口弧长差额由 Pause 精确补偿，总时长不变。无 ≥0.25 拍 Pause 余量时不动；偏移需 ≥8 砖且 ≥50% 离轴才处理。
- 配置升到 `configVersion 6`：`layoutEngine` 三态替代布尔 `trackLayout`；新版默认 `dp`，旧配置只有明确关过排版（`trackLayout=false` / `layoutDP=false`）才保留 `off`；面板「排版引擎」下拉 + 高级「弧长归正」。

### 修复

- **自动 Twirl 小转角**：新版弧长模型现在覆盖 `diffEff ≤ 1` 的所有非直线 / 非发卡转角（6 分 60°、附点八分 45° 等）。此前排版 / 闭环镜像翻号后，这些格子的弧长会从 `diffEff` 变成 `2−diffEff`，Pause 只能加时间、无法回退，导致采音整体漂移。`diffEff > 1` 保留原 ≥90° 规则，并对“小转角弧长已超目标”补一次兜底。
- **Twirl 弧长校验**：导出前按 `computeTileArcs` 的段和检查每段实际弧长是否超过目标拍长；超出的 floor 进入“导出检查”提醒，不静默丢拍。

### 精简

- **面板重构**：常用区只保留「核心模型 / Twirl 来源 / 轨道分区排版 / 生成装饰泳道」；变速偏移、吸附容差、快速跑动、排版方向/间距、多押折返方向、旧版双押旋转收进默认收起的「高级」。
- **删除固定项**：暂停修复 #1 恒开、暂停修复 #2 移除、导出前检查恒开、发卡后处理并入轨道排版；对应配置键从 `defaultConfig` 与面板移除。
- **合并吸附配置**：`snapNearInt` 并入 `snapTolerance`，`0` 表示关闭；旧配置 `snapNearInt=true` 保留原容差，否则写 `0`。
- **删除未暴露常量**：`autoTwirlThreshold` / `hairpinExclude` 改为代码内常量 `90` / `179.5`。
- **移除重复控件**：「模型预设」按钮并入核心模型切换；「小节拍数」只在导出设置中维护，多轨预览不再重复提供输入框。
- **条件显示**：旧版模型隐藏新版专属项；排版关闭时隐藏排版子项；装饰泳道关闭时隐藏其子项。
- `configVersion` 升到 5。

## 0.4.2

### 新版（modern）
- **变速对齐**：逐拍差改走工程 tempo map（`api.project.timeOfBeat`），角度 / Pause / 夹角检查都用真实时间差换算的「基础拍」；复杂变速段落不再按等拍网格累积漂移。onset 检测确认音频严格跟随该 tempo map。
- **Pause 修正**：`diffEff == 2` 时该格本身就是 2 拍（`[0,180]` 实测，Twirl 与否均为 2.0），不再额外补 `Pause 1`；修复 floor 675–692 等处每格多出一拍暂停。Pause 只用于 `diffEff > 2` 的长间隔。
- **Pause 时长按弧长扣减**：不再假设间隙末块固定占 1 拍；按最终 `angleData` + Twirl 奇偶解析每块的真实行进拍数（直行 1 / 发卡 2 / 带 Twirl 的 90° 1.5 / 多押折返块 0.125…），`duration = diffEff − 本段已行进拍数`（含上一主砖之后的折返块）。多押段不会再凭空补 `Pause 0.125`，`diffEff` 为 x.5 的长间隔也不再固定多停 0.5 拍。
- **自动 Twirl 跨回绕修正**：弧长模型的角差先归一到 `(−180°, 180°]`，修复多押折返块因 `angleData` 跨 `0/360` 回绕被误判为发卡而漏放 `Twirl`。
- **轨道分区排版**：新增「轨道分区排版」开关（默认开）与「排版方向」（`auto/right/up/natural`）、「排版轨道间距」。只改每格转角的左右符号（|转角| 不变）：先跑闭环镜像；镜像后密度 `< 0.5` 的谱保留原排版，否则回退到镜像前按主轴展开，并按音轨避开坐标。多押/中旋插入格不参与改向。
- **排版与自动 Twirl 捆绑**：翻转转角符号会把 90° 变成 270°，必须靠自动 Twirl 把每块拉回目标拍数；因此排版开启时强制自动 Twirl（手动/关闭会被覆盖并给出导出提醒）。
- **BPM 轨道**：倍频改为相对**上一个 BPM 点**累积（游戏编辑器口径）：`target = 当前 BPM × value`，无前置点则基于 `baseBpm`；`bpmMultiplier` 写 `target / 上一事件后的 BPM`。与 legacy 的累积语义统一，两模型差别仅在 `settings.bpm` / 事件写法。

### 兼容
- `legacy` 分支行为不变：排版 / 发卡后处理 / 吸附 / 快速跑动强制忽略，Pause 仍为 0.2 规则，导出与 0.2 逐字节一致。
- `configVersion` 升到 4：新增 `trackLayout/layoutMode/trackLaneGap`；旧配置按原值迁移，识别到 0.4.3 排版分支的配置时自动启用 `twirlMode="auto"`，避免「排版 + 手动 Twirl」导致节拍错误。

## 0.4.1

将 0.3.1–0.3.5 的修复与功能同步进本项目。**全部只在新版（modern）生效，legacy 导出仍与 0.2 逐字节一致。**

### 新版（modern）
- 倍频改为相对**基础 BPM**（`baseBpm × value`），`bpmMultiplier` 写相邻目标比值，`settings.bpm` 取首拍 BPM；不再累积衰减（0.3.1）。
- 新增**绝对拍位吸附** `snapBeatPos`：`snapNearInt` 开启时，踩点/多押/BPM/旋转/装饰都把近整数拍位置吸到整数，治 `640.9668` 这类杂点产生的 174° 假回头（0.3.2）。
- **Pause** 改用起点 beat 的 BPM，并按最终 `angleData` 判断发卡格：发卡占 2 拍、`diffEff=2` 被 carry 拉直时补 `Pause 1`、长发卡再减 1（0.3.3）。
- 自动 Twirl 改为**弧长模型**：按每格 `floorDiffEff` 目标行进区分短弧/长弧（8 分短弧、附点四分 270° 长弧）（0.3.4/0.3.5）。
- 新增 **`2.5°`** 多押角度选项；当前拍 BPM 严格小于基础 BPM 的 1/2 时，有效角度自动封顶 `min(设定角度, 2.5°)`，离开低速段恢复（0.3.5）。
- 关卡音乐：`songFilename` 取音频文件名；导出时把音频复制到关卡同目录（已存在则跳过）（0.3.4）。
- 默认 settings 对齐 v19 示例：`version 19` / `zoom 200` / 默认背景关（0.3.4）。

### 兼容
- `legacy` 分支行为不变：累积倍频、终点 BPM Pause、旧自动 Twirl、`audioName` 直接写入、0.2 默认 settings、不复制音频。
- 逐拍差仍统一走 `buildDiffTable`；`floorDiffEff` 只服务新版自动 Twirl。

## 0.4.0

双核心模型：保留旧版行为，同时补齐新版（0.3.0）全部功能。

### 兼容
- 新增 `coreModel`：`legacy`（0.2 行为）/ `modern`（0.3 行为），只切换 3 处分歧：
  多押折返方向、正常步进符号、Twirl 来源。
- 旧版模型 = 0.2 导出结果：轨道启发式（吸附 / 快速跑动 / 发卡后处理）强制忽略，
  即使配置里残留开启；保留 0.2 的同 floor 事件排序（`Twirl → Pause → SetSpeed`）。
- 新版模型 = 0.3 轨道生成；新版预设默认 `twirlMode="auto"`（新版轨道需要自动 Twirl 才正常）。
- `modern + 手动 Twirl` 仍与 0.3 默认一致。
- 配置加入 `configVersion` 与迁移：旧配置默认迁移为 `legacy`，
  旧 `doublePressTwirl` 保留为 `legacyDoubleTwirl`，不静默改谱。
- `doublePressTwirl` 语义不再复用：旧行为改名 `legacyDoubleTwirl`，
  新版自动 Twirl 改为 `twirlMode = "auto"`。

### 新增选项
- `pauseFix2` 暂停数值修复#2。
- `snapNearInt` + `snapTolerance` 近整拍吸附。
- `rapidRuns` 快速跑动形态。
- `normalizeAngles` 发卡弯同号 / 闭环朝上。
- `twirlMode`：`manual` / `auto` / `off`。
- `multiTurn`：`auto` / `inner` / `outer`（modern）。
- `fakeLanes` + `laneGap` + `spacingX` + `barBeats` 装饰泳道。
- `showChecks` 导出前检查开关。
- `autoTwirlThreshold` / `hairpinExclude` 自动 Twirl 阈值。

### 新增功能
- 装饰泳道：菱形/行星、小节线、播放头，导出 `bdg_lane_*.png`。
- 多轨预览面板 + 项目栏快捷按钮。
- 逐拍差统一为 `buildDiffTable`，角度/Pause/检查共用。
- 导出健壮性：取消保存、写入失败、素材写入失败均有提示与 `catch`。

### 修复
- 装饰物补齐 v19 字段，`relativeTo` 使用 `"Tile"`。
- 事件排序加入 `MoveDecorations`。

## 0.3.0
- 多押改为内圈折返，`carry` 按折返方向回落，后续走向跟随。
- 自动 Twirl 按最终 `angleData` 生成（默认关）。
- 快速跑动形态、近整拍吸附、发卡后处理（默认关）。
- 装饰泳道、多轨预览。

## 0.2.0
- 多押轨道（单轨 / 中旋 / 多押）、BPM 轨道（BPM 值 / 倍频累积）、暂停与变速补偿。
- 中旋 `[X₁, 999, X₂, 999, …, 原格]` 写法，零净偏移。
