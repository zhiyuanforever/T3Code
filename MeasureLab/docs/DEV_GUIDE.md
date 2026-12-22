# MeasureLab 开发者指南

本文档说明项目结构、共享组件 API 与模块开发约定。

## 目录结构

```
src/
  main.tsx / App.tsx / Home.tsx   应用入口、框架（侧边栏 + 顶栏 + hash 路由）、首页
  theme.tsx                       主题（深色 / 浅色），useTheme() 返回 { mode, palette, toggle }
  styles.css                      全局样式与 CSS 变量
  hooks/index.ts                  useAnimationFrame / useParams / useElementSize / useThrottledValue / useRecords
  components/
    ui.tsx                        Panel / Slider / Select / Toggle / Segmented / Button / Readout / ReadoutGrid / Badge / ControlGroup / Led / toast
    EChart.tsx                    ECharts 封装 <EChart option height />
    chart.ts                      baseOption / axis / line / zip / fmtNum / fmtSI / fmtAxis
    Tex.tsx                       KaTeX 公式 <Tex block>{'...'}</Tex>
    LabPage.tsx                   实验页面框架 + 实验指导（原理 / 公式 / 步骤 / 参数）
    RecordActions.tsx             “导出 CSV / 保存记录”按钮
    icons.tsx                     <Icon name="scope" />
  lib/                            纯函数数值内核（不依赖 React / DOM，可单元测试）
    math/complex.ts poly.ts ode.ts stats.ts
    dsp/fft.ts signals.ts
    data/store.ts csv.ts
  experiments/
    registry.ts                   实验注册表（标题、分组、图标、懒加载组件）
    <id>/<Name>Page.tsx           各实验页面（默认导出）
```

## 约定

1. **数值内核与界面分离**：所有物理模型、算法放在 `src/lib/<领域>/*.ts`，为纯函数，并配套 `*.test.ts`（vitest）做数值验证（与解析解、已知数据对照）。
2. **禁止假数据**：所有曲线都必须由模型实时计算得到。
3. **页面结构**：

```tsx
<LabPage id="xxx" doc={doc} actions={<RecordActions experimentId="xxx" getSnapshot={snapshot} />}>
  <div className="lab-layout">          {/* 左侧 300px 控制栏 + 右侧主区；.lab-layout.right 为右侧控制栏 */}
    <div className="lab-controls"> <Panel title="..."> <Slider .../> </Panel> </div>
    <div className="lab-main"> <Panel title="..."><EChart option={...} height={320} /></Panel> </div>
  </div>
</LabPage>
```

常用布局类：`.lab-layout`、`.lab-controls`、`.lab-main`、`.grid-2/3/4`、`.stack`、`.row`、`.screen-frame`（示波器屏幕底框）、`.three-host`、`.data-table`、`.hint`、`.kbd`。

4. **图表**：用 `baseOption(palette)` + `axis(palette, {...})` + `line(name, data, color)` 构造 ECharts 配置，`palette` 来自 `useTheme()`，保证深浅色主题统一。配置对象用 `useMemo` 生成；实时动画数据可用 `useThrottledValue` 降频到 20–30 Hz。
5. **实时仿真**：用 `useAnimationFrame((dt) => {...}, running)`，仿真状态放在 `useRef` 中，按固定步长子步积分，再以节流频率 `setState` 驱动图表。
6. **实验记录**：`getSnapshot()` 返回 `{ params, metrics, series: [{ name, columns, rows }] }`，列名带单位，例如 `"t (s)"`。
7. **文档**：`ExperimentDoc` = `{ objective[], principle[], formulas[{tex, desc}], steps[], params[{name, symbol, unit, range, desc}], questions? }`。中文撰写，公式使用 LaTeX。
8. **样式**：模块私有样式写在 `src/experiments/<id>/<id>.css` 并在页面中 import，使用全局 CSS 变量（`--panel`、`--border`、`--accent`、`--ch1..4`、`--screen`、`--text-dim`、`--mono` 等），类名加模块前缀避免冲突。
9. **测试 id**：关键控件和读数加 `data-testid`（Slider/Select/Toggle 支持 `testId`，Readout 支持 `testId`），便于浏览器自动化测试。

## 工具脚本

- `npm run dev` 开发服务器；`npm run build` 类型检查 + 构建；`npm test` 单元测试；`npm run e2e` 浏览器自动化测试。
- `node scripts/shot.mjs <url> <out.png> [宽] [高] [dark|light] [等待ms] [全页0|1]`：使用本机 Chrome 截图并打印控制台错误。
