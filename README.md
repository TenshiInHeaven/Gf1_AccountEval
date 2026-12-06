# Gf1_AccountEval · 少前账号强度工坊

GitHub: https://github.com/TenshiInHeaven/Gf1_AccountEval

一个独立的、本地优先的《少女前线 1》账号配置提取与四维强度评估小软件。Qt（PySide6）桌面端，读取仓库人形、妖精、融合势力、装备与图鉴，并用手上的四张榜单给出 **人形 / 妖精 / 融合势力 / 装备** 四个维度的评分和建议。

> **License**：代码、脚本、文档和数据表为 **MIT**；`assets/` 等美术素材不属于 MIT，版权归 Sunborn / 散爆及各自权利人，详见 [LICENSE](LICENSE) 和 [ASSETS_LICENSE.md](ASSETS_LICENSE.md)。

## 支持范围（重要）

| 客户端 | 支持情况 | 说明 |
|---|---|---|
| PC 国服 / 正常登录的官方客户端 | 支持 | XLua 实时读取；Frida attach 后读 `CS.GameData` |
| 正常 HTTP 登录、登录响应中返回 `uid/sign` 的客户端 | 支持（实验） | 本地代理先解出 `SYS_KEY_UPGRADE`，再用当前 sign 解 `Index/index` |
| **台服 / 日服 / 美服 Android** | 支持 | 重启客户端即可，和 PC 国服流程一样 |
| **国服复活版 / PC 继承客户端（`.pt` / 日服壳）** | **支持，但必须全新登录** | 抓包生效后要完成一次**退出登录 / 切换账号 → 重新输入账密**；只重启客户端会复用缓存登录态，不产生 `getUidPC`，sign 为空 |

> 国服复活版的关键不是“代理不行”，而是**登录时机**：  
> 抓包运行期间必须退出登录 / 切换账号并重新输入账密；日志里出现 `Index/getUidPC` 和 `[KEY] uid/sign` 后，`Index/index` 才能解密。  
> 台服 / 日服 / 美服只需要重启客户端，和 PC 国服流程一样。


## 第一次使用（3 步）

1. 下载仓库 ZIP，解压后双击 **`构建（首次运行必须）.bat`**，等待依赖安装完成
2. 双击 **`运行.bat`** 打开桌面版
3. 点右上角 **「提取账号」**：游戏已登录就选实时提取，否则导入 `account_snapshot.json`

完整图文步骤（实时提取、快照导入、Android 抓包、常见问题）见 **[docs/USAGE.md](docs/USAGE.md)**。  
应用内点右上角 **「帮助」**（或按 **F1**）可查看正常流程和 Android 抓包流程，对应文档：[docs/HELP.md](docs/HELP.md)。


> 账号数据在服务器上，本地没有完整仓库存档。本工具不猜本地缓存，而是通过游戏自带的 **XLua 运行时** 只读读取 `CS.GameData`，一次提取、立即 detach；也可以导入之前保存的 JSON 快照。

![总览](docs/screenshots/dashboard.png)

## 功能

- **一键提取账号**：游戏登录后点击「提取账号」，通过 Frida 在 `LuaEnv.Tick` 主线程执行一次只读 Lua，导出：
  - `CS.GameData.listGun`（仓库人形，含等级 / 扩编 / 改造 / 好感 / 编队）
  - `CS.GameData.listFairy`（妖精，含等级 / 品质 / 技能 / 复制数）
  - `CS.GameData.listEquip`（装备，用于装备需求计数）
  - `CS.GameData.listSangvisGun`（融合势力，含等级 / 扩编 / 解析）
  - `CS.GameData.listVehicle`（载具）
  - `CS.GameData.userInfo`（UID / 昵称 / 等级 / 上限）
- **快照导入 / 导出**：所有提取结果保存为 `snapshots/account_*.json`，可跨机器导入；窗口右上角 **「导出账号」** 可把当前账号原始配置另存为 JSON。
- **评分 JSON 导入 / 导出**：设置页可导出人形 / 妖精 / 融合势力的完整档位、`recommend` 萌新推荐等级和备注；修改 JSON 后直接导入，无需重新打包。
- **图鉴**：499 个可编入人形（三改合并到原型）、50 种妖精、57 个融合势力单位；剧情 NPC / 友军 / 不可编队单位不展示，区分已拥有 / 未拥有。
- **组件图鉴**：141 件机动装甲组件的词条池 / 配件技能池 / 主技能，本地 `component_codex.json`，不导入账号也能看。
- **四维评分**：人形 40% + 妖精 20% + 融合势力 20% + 装备 20%，带雷达图、等级分布、短板建议。
- **多强度条件同时筛选**：人形 / 妖精 / 融合势力 / 图鉴页的强度 chip 支持多选，例如同时看 `SS + S`，再叠加类型、搜索、只看已拥有 / 只看未拥有。
- **排序**：支持综合推荐度（强度优先，推荐次之）、萌新推荐度（推荐卡面优先，同推荐按强度）、游戏编号、星级。
- **基础星级**：卡片显示原型基础星级；三改沿用原型星级，不把改造的 6★ 当成基础星级。装备目标默认按 **五星校准** 测评。
- **星标收藏**：所有单位卡片右上角可点星收藏；支持「只看收藏」筛选，设置页可导出收藏 JSON，方便截图分享。
- **逐条复制详情**：点击任意单位卡片可查看每一条复制记录（妖精按 5★/4★/3★/2★/1★ 分组，显示等级、技能、装备、编队；人形显示等级、改造、好感、编队；融合势力显示扩编、解析）。好感按 **0–200** 显示，不再显示六位原始值。
- **平滑过渡**：Qt `QPropertyAnimation` + `QGraphicsOpacityEffect` 做页面淡入和筛选结果淡入，不依赖第三方动画库。
- **Android 一键抓包**：自动检测 MuMu / LDPlayer / BlueStacks / Nox / Android SDK 的 `adb`，并自动探测 MuMu 12 的 `16384 / 16416 / 16448 / 16480` 与旧版 `7555 / 7556` ADB 端口；选择台服 / 日服 / 美服 / 国服复活版后自动选端口、配置代理和 `adb reverse`；国服复活版额外处理 `18765/18766` 桥接。国服复活版需要退出登录 / 切换账号并重新输入账密；其他区服重启游戏即可。成功后直接载入账号，也支持从 `/sdcard/Download/` 拉取显式导出的快照。
- **头像标识**：人形/妖精优先使用游戏 `resourceiconspinehead` / `resourcefairy` 资源包中的头像；融合势力改为提取 `character*spine.ab` 的战场 Q 版 Spine 小人并渲染成小全身头像，活动皮肤也使用对应皮肤的 Q 版模型；只有缺少 Q 版模型时才回退官方小图/占位图。
- **WebUI / PWA / Android**：同一套静态页面可跑在 PC 浏览器、Android PWA 和 WebView APK；头像、榜单、归海 / 秋水组件表全部内置，运行时只需要账号快照。支持 `/api/latest` 连接 PC 端最新快照、文件导入、离线缓存。
- **本地优先**：不上传账号数据，不写入游戏，不修改内存；快照默认保存在项目目录。

## 界面

| 人形仓库 | 妖精 |
|---|---|
| ![人形](docs/screenshots/dolls.png) | ![妖精](docs/screenshots/fairies.png) |

| 融合势力 | 装备需求 |
|---|---|
| ![融合势力](docs/screenshots/sangvis.png) | ![装备](docs/screenshots/equipment.png) |

![融合势力 Q 版头像](docs/screenshots/sf_q_avatars.png)

![妖精复制详情](docs/screenshots/fairy_copies.png)

点击任意单位卡片可查看逐条复制记录；妖精不会再把“最高品质 × 总数”误显示成全部满星，而是按 `5★×2 / 3★×1 / 1★×6` 这种品质分布展开，并显示每一条的等级、技能、装备与编队。

![图鉴](docs/screenshots/codex.png)

![多强度条件同时筛选](docs/screenshots/multi_filter.png)

## 构建环境（Windows）

从仓库根目录双击或运行：

```bat
构建（首次运行必须）.bat
```

它会：

1. 下载 Python 3.12 **embeddable** 运行时到 `runtime\python`（不需要系统 Python）
2. 配置 pip，安装最小运行依赖 `requirements/runtime.txt`（PySide6-Essentials + Pillow + Frida）
3. 运行 47 个单元测试

> 默认是最小运行：只装桌面端运行所需依赖（含 Frida 账号提取），不含 Android / UnityPy。需要 Android 抓包加 `--with-android`；素材提取加 `--with-extract`。

需要运行头像/素材提取脚本时，先安装可选依赖（这一步**不会自动重提取**）：

```bat
构建（首次运行必须）.bat --with-extract
```

然后按 `## 重建数据 / 头像` 里的命令显式运行 `tools/extract_avatars.py` / `tools/extract_sf_spine.py` / `tools/extract_sf_static_avatars.py`，并传入 `--game-root`。

（会额外安装 `UnityPy`；仍需要本机游戏 `Res/Pc` 目录和 `local_paths.json`。）

> **普通用户不需要 `dataMiner`、`Portrait_showcase` 或 UnityPy。**  
> 这些只用于维护者重建图鉴/头像；仓库已经包含 `app/data` 和 `assets/avatars`，正常安装后直接运行即可。实时读取账号走 Frida/XLua，也不会调用 `dataMiner`。

## 快速开始

### 方式一：直接运行（推荐）

```powershell
cd E:\python\gf_forge\account_evaluate
.\运行.bat
```

`运行.bat` 使用项目内自包含的 `runtime\python`，不再依赖系统 Python 或 `.venv`。

开发/调试时也可以手动使用 `.venv`：

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements/base.txt
.\.venv\Scripts\python.exe -m app.main
```

依赖：

| 依赖 | 用途 |
|---|---|
| `PySide6-Essentials` | Qt 桌面界面 |
| `Pillow` | 头像提取 / 占位图生成（运行时可不用，打包数据已生成） |
| `frida==16.5.9` | 可选；实时从游戏 XLua 提取账号 |

没有游戏账号也可以直接启动：默认载入 `app/data/sample_account.json`（2026-11-07 的真实账号导出示例）。

### 方式二：导入快照

启动后点击右上角「提取账号」→「方式 B · 导入快照 JSON」，选择 `snapshots/account_*.json`。

## 账号提取说明

### 为什么不用本地缓存

《少女前线 1》PC 端的 `LocalLow/上海散爆网络科技有限公司/少女前线` 下只有活动图、回放、Profiler 等缓存，没有完整仓库存档；账号数据由服务器下发。所以切换账号后本地文件不会给出完整配置。

### 实际路径

`app/capture/live.py` 检测进程时优先使用 Frida；如果 Frida 进程枚举被反作弊/权限拦截，会回退到 Windows `tasklist`，因此「检测游戏」仍能显示 `GrilsFrontLine.exe` 的 PID。

`app/capture/live.py` 通过 `app/capture/lua_eval.py` 附身 `GrilsFrontLine.exe`：

1. 在 `XLua.LuaEnv.Tick` 上挂一次性 hook；
2. 从 `LuaEnv` 对象 +16 取出 `lua_State*`；
3. 调用 `xlua.dll` 的 `luaL_loadstring` / `lua_pcall`；
4. 执行只读 Lua，读取 `CS.GameData`；
5. 结果按 `@@META / @@ROSTER / @@FAIRIES / @@EQUIPMENT / @@SANGVIS / @@VEHICLES` 分段返回；
6. 解析后写入快照，立即 `detachAll()`。

> `lua_eval.py` 里的 `UnityPlayer.dll + 0x15cd9e0` 是当前 PC 客户端版本的 IL2CPP API 表偏移；游戏大版本更新后如果提取失败，需要按 `dataMiner` 里的方法重新定位。脚本本身只读，不注入战斗、不改数据。

### 使用步骤

1. 启动游戏并登录到主界面；
2. 打开本软件，点击右上角「提取账号」；
3. 点「检测游戏」确认 PID，再点「开始提取」；
4. 成功后自动载入并保存快照。

## Android 模拟器 / 真机

「提取账号」窗口里的 **方式 C** 走 ADB，不依赖 PC 客户端：

1. 先启动 MuMu / LDPlayer / BlueStacks / Nox，或连接开启 USB 调试的 Android 真机；
2. 点「检测设备」，自动查找 `adb.exe`、设备 serial 和少前包名（国服 / 国际服 / 日服 / 韩服 / 台服）；
3. 「启动游戏」用 `adb shell monkey` 拉起游戏；
4. 「从设备导入快照」拉取设备上的：
   - `/sdcard/Download/gf_account_snapshot.json`
   - `/sdcard/gf_account_snapshot.json`
   - `/sdcard/Android/data/<包名>/files/gf_account_snapshot.json`

Android 端只需要把快照 JSON 放到上述路径，桌面端即可导入并参与四维评分。快照 schema 与 PC 端一致，可直接参考 [`app/data/sample_account.json`](app/data/sample_account.json)。

### Android 模拟器一键抓包（无需 root）

桌面端 **「提取账号」→「一键抓包」** 会自动检测 ADB / 模拟器、选择区服、配置端口和代理。也可以手动运行：

```powershell
构建（首次运行必须）.bat
python tools\android_proxy_capture.py --port 18080 --push-ca
```

1. 选择台服 / 日服 / 美服 / 国服复活版
2. 台服 / 日服 / 美服：重启游戏即可；国服复活版：退出登录 / 切换账号并重新输入账密
3. 看到 `[SNAP]` 后自动生成 `snapshots/account_android_*.json`
4. 桌面版「提取账号 → 导入快照」选择它

抓到的原始 `Index` 也会保留为 `snapshots/index_*.json`。如果已经保存了原始响应，可以离线转换：

```powershell
python tools\android_proxy_capture.py --from-index snapshots\index_xxx.json
```

注意：这是 **协议层抓包**，不是 Frida 进程读取；它依赖客户端信任本地 CA。若客户端升级后启用证书固定，则需要改抓包方式。详见 [docs/USAGE.md](docs/USAGE.md)。

> **国服复活版 / PC 继承客户端支持，但必须“全新登录”。**  
> 抓包运行期间要在游戏里退出登录 / 切换账号，再重新输入账密；日志里出现 `Index/getUidPC` 和 `[KEY] uid/sign` 后，`Index/index` 才能解密。台服 / 日服 / 美服只需要重启客户端。


![Android ADB 桥接](docs/screenshots/android_capture.png)

### 安全边界

- `adb devices`、`pm list packages`、`pidof` 属于普通 ADB 调试查询，不等同于越权读取；但开启 USB 调试 / root 本身会扩大攻击面。
- **本项目的 Android 路径不读取游戏内存、不注入进程**。如果要像 PC 端那样在 Android 进程内读 `GameData`，需要 root + Frida + 针对 Android 的 IL2CPP/XLua 偏移，这可能被反外挂或安全软件判定为异常/越权，风险由使用者承担。
- 更稳妥的 Android 方案是从游戏侧导出快照后由 ADB 拉取；不建议在主账号上默认开启 root/Frida。

## 评分口径

### 人形

来源：`烧钱强度表.xlsx` 的「强度表」+ `人形强度榜.jpeg`。

| 档位 | 榜单分类 | 分值 |
|---|---|---:|
| SS | 三体人 | 100 |
| S | 秃洞常用好手 | 86 |
| A- | 秃洞可用但不是必须 | 72 |
| B | 食之无味弃之可惜 / 同类型有上位替代 | 56 |
| C | 数值不够 / 秃洞特化解 / 未来可期 / 打靶竞速 / 战区大神 | 40 |
| Sp | 练级 / 生产资料 | 34 |

未上榜默认 C。评分 = 前 12 名平均分 × 70% + 仓库广度 × 30%。

### 妖精

来源：`妖精强度榜.png`（2026-03-07，不含联动妖精）。

| 档位 | 榜单分类 | 分值 |
|---|---|---:|
| SS | T0（空降） | 100 |
| S | T1 | 86 |
| A | T2 | 70 |
| C | T3 / T4 / 特殊用途 | 40 |

评分 = 前 6 名平均分 × 75% + 41 种图鉴广度 × 25%。

### 融合势力

来源：`铁血强度榜.png` + `铁血配队一图流.jpeg`。

| 档位 | 榜单分类 | 分值 |
|---|---|---:|
| SS | 最上方「夯」：稻草人 | 100 |
| A | 数值不够手操来救 / 难救 | 82 |
| A- | 铁血配队一图流中有名字的配队单位 | 72 |
| B | 有点机制的区 | 60 |
| C | 区 / 区中区 / 未上榜 | 40 |

评分 = 前 5 名平均分 × 75% + 40 个目标广度 × 25%。

> A- 是配队可用档：`钢狮 / 猎豹 / 狙 / 机枪 / 兵蚁 / EX切割者 / EX圣盾 / EX龙骑 / EX狙 / EX机枪 / 僵尸新娘 / 黑雷 / 鏨厂 / 银蛛 / 姜饼护卫者 / 万圣魔女` 等按图内名字映射到实际单位。稻草人保留 SS，其余图中单位统一 A-。

### 人形 A- 皇冠

`卡尔卡诺M91/38` 为 **A- 档皇冠卡**：A- 档内置顶，金色渐变卡面和 `♛ A-` 徽标。

档位牌只表示强度：**SS 金 / S 绿 / A-、A 蓝 / B 白 / C 灰 / Sp 紫**。  
**金色渐变卡面**与强度档位分离，表示「推荐萌新练」，可在评分 JSON 中单独设置 `recommend`。推荐等级分 `gold / green / blue / white / gray` 五档，对应金色、绿色、蓝色、白色、灰色卡面（淡色玻璃渐变，不抢强度牌的颜色）。

### 评分 JSON

设置页 → **评分数据（可导入 / 导出）**。导出后结构大致为：

```json
{
  "schema": 1,
  "kinds": {
    "doll": {
      "tiers": [{"id": "SS", "label": "SS", "score": 100}],
      "entries": [
        {"name": "TPS", "tier": "SS", "recommend": "gold"}
      ]
    },
    "fairy": {"tiers": [], "entries": []},
    "sangvis": {"tiers": [], "entries": []}
  }
}
```

导入后会写入本地 `app/data/tierlists/*.local.json`，不修改仓库内置榜单；设置页也可以一键恢复内置评分。  
启动时优先读取这些 `*.local.json`，没有本地覆盖时才读取内置 `dolls.json / fairies.json / sangvis.json`。`exports/ratings_export.json` 只是手动导出的备份，**不会**在启动时自动加载，必须在设置页重新导入。

### 装备

来源：**秋水Ameth 排行关卡表格合集**中的所有活动梯队配置表，按每件装备在各表出现次数的最大值统计；无记录项沿用旧一图流历史值。当前 27 项，目标总数为 **217**。装备页可在「评价范围」切换「全量最大」和逐个活动评价；没有公开数据的活动会标记「无数据」。只比较目标个数与当前个数：

- 配件 8 项，权重 35%；子弹 10 项，权重 40%；人形 9 项，权重 25%。
- 单项完成度 = `min(当前, 目标) / 目标`；总分 = 分类完成度按权重加权。
- 当前个数按 `listEquip` 的 `info.id` 匹配 STC 装备表的 `category/type/code/name` 统计；高穿等特殊子类按名称/代码区分，规则见 `app/data/equipment_targets.json`。

### 机动装甲组件方案

来源与规模：

- **归海临渊**：`机动装甲武器.png`（2025/11/16）。逐行抄录为 **25 件组件 / 42 条主词条方案 / 183 条词条组合**，数据在 `app/data/guihai_weapons.json`，人读版在 `docs/guihai_weapons.md`（另附 `docs/guihai_weapons.csv`）。
- **秋水Ameth**：组件表不是一张总表，而是按积分关卡分散在各活动腾讯文档的「主战坦克 / 战术人型机甲」页。当前收录 **8 个活动 / 21 张表 / 189 条组件需求 / 29 件去重组件**，每张表固定 **9 件**（4 个通用芯片 + 5 个其他组件），数据在 `app/data/qiushui_components.json`，人读版在 `docs/qiushui_components.md`（另附 csv）。旧版「图1 主战坦克 - 组件词条」作为参考表保留在 JSON 的 `reference` 字段。未覆盖：坠入兔洞Plus、混沌落幕Plus 的文档当前要求登录；虚数迷宫Plus、马蜂窝Plus、秘密涡点Plus、驱雾行动Plus、噩梦迷城Plus、逃亡圣咏 没有组件页。
- **老吴仙人**：组件清单同样 **9 件**，其中加农炮 / 电磁枪 / 护盾发生器只出现在老吴方案。

匹配口径：

- 归海按整条组合校验：组件名相同，且词条里同时包含「主词条 + 副词条1 + 副词条2」才算命中；芯片只校验两条词条。同一件组件最多可命中多条组合。
- 秋水按每张积分关卡表校验：组件名相同且同时拥有「属性词条1 + 属性词条2」才算命中；「任意词条」是推荐项，不强制。跨活动取并集。
- 老吴按图2 的 9 件认可组件 + 可接受词条校验（空词条 = 任意），方案页单独列出。
- 「组件」页显示账号实际持有的组件并支持金 / 绿 / 灰筛选，行尾标注归海 / 秋水 / 老吴命中；「方案」页分「归海一图流」「秋水各积分关卡」「老吴方案」三个标签，分别列 183 条组合、21 张表 / 189 条需求、9 件认可组件，均按仓库标「已拥有 / 缺失」，支持组、活动、类型、状态和关键词筛选（界面见 `docs/screenshots/schemes.png`、`docs/screenshots/qiushui.png` 与 `docs/screenshots/components.png`）。

## WebUI / PWA / Android

同一套 `web/` 静态页面，三种用法：

1. **PC WebUI**：`.\run_web.ps1` → `http://127.0.0.1:8770/`
2. **Android PWA**：`adb reverse tcp:8770 tcp:8770` 后手机 Chrome 打开 `http://localhost:8770/` → 安装应用
3. **Android APK**：`android/` WebView 套壳，资源全内置、离线可用（需 Android Studio 构建）

关键设计：

- 头像、图鉴、榜单、装备、归海 / 秋水组件表全部内置，运行时只需要**账号登录后的快照 JSON**；另带本地 **组件图鉴**（141 件组件的词条池 / 配件池），不导入 JSON 也能看。
- `web/serve.py` 提供 `/api/latest`：自动读取 `snapshots/account_*.json`，并合并同 UID 的 `index_*.json` 组件数据；PWA 在 PC 同源环境会自动尝试。
- 手机/电脑配合：电脑（模拟器 / root 设备）负责抓取并导出 JSON，手机只读导入；手机端不抓包、不代理、不需要扫码或局域网配对。
- PWA 支持文件导入、URL 连接（`?snapshot=`）、离线缓存；`data/core.json` 是 Service Worker 预缓存清单。
- 单位页支持排序（综合 / 萌新 / 编号 / 星级）、收藏 + 只看收藏；卡片显示基础星级（三改沿用原型星级），装备页默认按五星校准；设置页支持评分 / 收藏 / 快照导入导出。
- `tools/build_web.py` 生成 `web/data` 与头像副本；`tools/export_web_snapshot.py` 导出合并快照；`tools/build_android_assets.py` 生成 APK 资源。
- 与 Qt 端的功能对照见 [`docs/webui_parity.md`](docs/webui_parity.md)；详细说明见 [`web/README.md`](web/README.md) 与 [`android/README.md`](android/README.md)。

| WebUI 总览 | PWA 组件 |
|---|---|
| ![WebUI 总览](docs/screenshots/pwa_dashboard.png) | ![PWA 组件](docs/screenshots/pwa_components.png) |

| 人形仓库（金/绿/蓝卡 + 评分） |
|---|
| ![PWA 人形](docs/screenshots/pwa_dolls.png) |

| 组件图鉴（141 件 / 词条 / 配件） |
|---|
| ![组件图鉴](docs/screenshots/pwa_component_codex.png) |

| Qt 组件图鉴 |
|---|
| ![Qt 组件图鉴](docs/screenshots/qt_component_codex.png) |

| Qt XM3（单卡 + 基础 ★★★★） |
|---|
| ![Qt XM3](docs/screenshots/qt_xm3.png) |

| PWA 方案（秋水各关卡） |
|---|
| ![PWA 方案](docs/screenshots/pwa_schemes.png) |

| PWA 老吴方案（9 件认可组件） |
|---|
| ![PWA 老吴](docs/screenshots/pwa_laowu.png) |

| PWA 手机端（500px 视口） |
|---|
| ![PWA 手机](docs/screenshots/pwa_mobile.png) |

| PWA 设置（评分 / 收藏 / 快照） |
|---|
| ![PWA 设置](docs/screenshots/pwa_settings.png) |

| Android 只读模式（图鉴 / 当前 / JSON） |
|---|
| ![Android 只读](docs/screenshots/pwa_android.png) |

## 数据与目录

```
account_evaluate/
├─ app/
│  ├─ main.py                 # 启动入口
│  ├─ state.py                # 全局账号状态
│  ├─ capture/                # Frida + XLua 实时提取
│  ├─ core/                   # 归一化 / 图鉴 / 榜单 / 装备 / 评分
│  ├─ data/
│  │  ├─ codex/               # 全量单位（含别名与头像路径）
│  │  ├─ tierlists/           # 四张榜单的落库 JSON
│  │  ├─ equipment_items.json # STC 装备目录
│  │  ├─ equipment_targets.json
│  │  ├─ components.json       # 三套方案清单
│  │  ├─ guihai_weapons.json   # 归海 25 件 / 183 条词条组合
│  │  ├─ qiushui_components.json # 秋水 8 活动 / 21 张表 / 189 条需求
│  │  └─ sample_account.json  # 内置示例快照
│  └─ ui/                     # Qt 页面 / 主题 / 组件
├─ assets/avatars/            # 已提取的人形 / 妖精 / 融合势力头像
├─ tools/                     # 数据构建、头像提取、示例快照生成
├─ tests/                     # 纯标准库 unittest
├─ docs/                      # 截图 / 帮助 / 方案全表 / 来源图
│  ├─ HELP.md                 # 应用内帮助（F1）
│  ├─ USAGE.md                # 安装与使用说明
│  ├─ screenshots/            # README / 对照截图
│  └─ repo/                   # 原始榜单图 / 组件来源图 / Excel（人工核对用）
├─ web/                       # WebUI / PWA 静态页面 + serve.py
├─ android/                   # Android WebView 只读套壳工程
├─ exports/                   # 导出的快照 / 评分 / 收藏（gitignore，仅留 .gitkeep）
├─ snapshots/                 # 本地账号 / 索引快照（gitignore）
├─ 运行.bat                    # Qt 桌面端（自包含 runtime）
├─ run_web.ps1 / run_web.bat  # WebUI / PWA
├─ requirements/              # runtime / base / android / extract / web
├─ 构建（首次运行必须）.bat      # 下载 embeddable Python + 安装最小依赖
├─ runtime/                   # 构建生成的自包含 Python（gitignore）
└─ pyproject.toml
```

`docs/repo/` 里的榜单图/Excel 只用于来源标注和人工核对，**不是运行时依赖**；运行 app 读取的是 `app/data/tierlists/*.json` 和 `app/data/equipment_targets.json`。如果删掉它们，程序仍可运行，但建议同步更新 `ASSETS_LICENSE.md` 和上面的来源说明。

## 重建数据 / 头像

需要工作区里的原始素材与 `dataMiner` 导出：

```powershell
# 1) 图鉴 + 别名 + 装备目录
python tools\build_data.py --workspace E:\python\gf_forge

# 2) 示例账号快照
python tools\build_sample.py --workspace E:\python\gf_forge

# 2b) 归海词条全表（改 tools\build_guihai_catalog.py 后重跑）
python tools\build_guihai_catalog.py

# 2c) 秋水各积分关卡组件表（先抓取腾讯文档原始 JSON，再生成）
python tools\build_qiushui_catalog.py --raw Tmp\qiushui_raw.json

# 2d) 全量组件图鉴：141 件组件 / 17 类词条池 / 配件池（从 STC + 文本表生成）
python tools\build_component_codex.py --workspace E:\python\gf_forge

# 3) 人形 / 妖精头像（需要 UnityPy；可直接用工作区 .sim 的 Python）
E:\python\gf_forge\.sim\Scripts\python.exe tools\extract_avatars.py ^
  --workspace E:\python\gf_forge ^
  --game-root "D:\work_software\steam\steamapps\common\GIRLS' FRONTLINE"

# 4) 融合势力 Spine 素材（可选，仅在需要重渲染 Q 版头像时）
E:\python\gf_forge\.sim\Scripts\python.exe tools\extract_sf_spine.py ^
  --game-root "D:\work_software\steam\steamapps\common\GIRLS' FRONTLINE"

# 5) 无 Spine 的 SWAP 使用官方 2D sprite（Striker/Dragoon/Aegis/Jaeger）
E:\python\gf_forge\.sim\Scripts\python.exe tools\extract_sf_static_avatars.py ^
  --game-root "D:\work_software\steam\steamapps\common\GIRLS' FRONTLINE"
```

`tools/extract_avatars.py` 负责普通人形/妖精头像和占位图；融合势力大部分从 `character*spine.ab` 提取 Spine 2.1 战场 Q 版小人并渲染成小全身头像。`Striker_SWAP`、`Dragoon_SWAP`、`Aegis_SWAP`、`Jaeger_SWAP` 没有可用 Spine 骨架，但对应 `character*swap.ab` 内含官方 `_SS` 2D sprite，已用 `extract_sf_static_avatars.py` 提取，不再裁切原画头部。当前头像已生成在 `assets/avatars/`，正常使用不需要重跑。

## 测试

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

覆盖：名称归一化、图鉴规模、榜单解析、四维评分、装备目标计数、归海词条全表（183 条 / 25 件）、秋水各积分关卡表（8 活动 / 21 表 / 189 条）、词条组合匹配、XLua TSV 解析。

## 已知限制

- **实时提取依赖当前 PC 客户端版本**：Frida 偏移、`xlua.dll`、`CS.GameData` 字段名都可能随更新变化；当前国服客户端已实测可读到 UID / 昵称 / 等级 / 仓库计数，但游戏更新后可能需要重新定位；失败会明确提示改用导入快照。
- **实时提取不包含队伍/梯队配置**：当前 Lua 脚本读取人形、妖精、装备、融合势力和载具；`teams` / `squads` 为空，不影响四维评分，但“账号完整队伍配置”尚未覆盖。
- **融合势力示例不完整**：内置示例只从 2026-11-07 的编队里观察到 10 个单位；实时提取会读取完整的 `listSangvisGun`。
- **融合势力 Q 版头像**：大部分单位使用 `character*spine.ab` 的战场 Q 版小人；`Striker_SWAP`、`Dragoon_SWAP`、`Aegis_SWAP`、`Jaeger_SWAP` 没有可用 Spine 骨架，已改为从对应 `character*swap.ab` 提取官方 `_SS` 立绘/战斗 sprite，不再裁切头像。
- **榜单是主观的**：人形档位来自表格作者，融合势力 A- / A / B / C 是按图内层级与配队图归并的；本项目只做落库和评分，不代表官方。
- **装备「低穿 / 高穿」是社区口径**：本版把「高穿」明确为 **500 穿甲值**，当前对应 **第三方穿甲弹**（唯一 500 穿装备）；装备页「调整对应规则」可分三个区（配件 / 子弹 / 人形）编辑 match JSON 与目标数量，也支持导入 / 导出规则 JSON，保存到本地 `equipment_rules.local.json` 并立即重算。
- **机动装甲组件**：「组件」页显示账号实际持有的组件（名字 / 词条 / `×N`），按通用组件 / 其他组件分栏；归海按 183 条完整词条组合逐条校验，秋水按 21 张积分关卡表逐条校验，老吴按 9 件认可组件 + 可接受词条校验，行尾标注「归N 秋M 老吴」命中。「方案」页分三个标签：归海列 183 条组合，秋水列 8 个活动 / 21 张表 / 189 条需求，老吴列 9 件认可组件，都按仓库标记已拥有 / 缺失并支持筛选。秋水表按活动分散在腾讯文档的「主战坦克 / 战术人型机甲」页，每张表 9 件；旧版图1 总表作为参考单独保留。
- **安卓端只读**：APK / PWA 只读取已有 JSON / 内置图鉴，不抓包、不代理、不登录游戏；账号快照由 PC 端生成后导入或连接。
- **账号隐私**：快照包含 UID、昵称、仓库；默认只写本地 `snapshots/`，请不要把快照公开上传。

## 致谢

感谢群友 **ルネツア.** 指出 Mod3 / 剧情人物 codex 的名称与匹配问题，**宁姆格福王朝灵庙** 的帮助，以及 **反熵盒afla**、**秋水Ameth**、**归海临渊** 提供的强度排行、养成方案、装备与组件资料。  
没有你们的校对、榜单和数据，这个项目不会这么完整。

## 免责声明

本项目仅用于个人账号的离线整理与研究，不修改游戏、不绕过登录、不提供账号代练或交易功能。使用实时提取即表示你了解并接受对本地客户端进行只读附身调试的风险；请遵守游戏服务条款。
