import type { ExperimentDoc } from '@/components/LabPage';

export const circuitsDoc: ExperimentDoc = {
  objective: [
    '掌握 RC、RL 一阶电路与 RLC 串联/并联二阶电路的时域微分方程建模方法，理解电容电压与电感电流的连续性约束。',
    '观测一阶电路阶跃响应的时间常数 τ（t = τ 时达到稳态值的 63.2%），验证二阶电路过阻尼、临界阻尼、欠阻尼及无损等幅振荡的动态特性。',
    '掌握正弦稳态相量法与复阻抗分析，通过伯德图（幅频/相频）、阻抗曲线与旋转相量图理解谐振频率 f₀、品质因数 Q 与 −3 dB 通频带 BW。',
    '对比四阶 Runge–Kutta（RK4）数值积分与解析解的精度，验证无损 LC 回路中的电磁能量守恒规律。',
  ],
  principle: [
    <>
      动态电路的核心在于储能元件的伏安微分关系：电容遵循 <strong>iC = C·dvC/dt</strong>，电感遵循{' '}
      <strong>vL = L·diL/dt</strong>。由于有限功率下储能不能突变，电容电压 vC 与电感电流 iL 构成系统的自然状态变量{' '}
      <strong>x = [vC, iL]ᵀ</strong>。由基尔霍夫定律可导出线性定常状态方程 dx/dt = A·x + B·vs(t)。
    </>,
    <>
      <strong>一阶 RC / RL 电路</strong>的阶跃响应按单一指数规律趋于稳态，其快慢由时间常数 <strong>τ = RC</strong>（或{' '}
      <strong>τ = L/R</strong>）决定。在 t = τ 时刻响应达到终值的 1 − e⁻¹ ≈ 63.21%，经过约 3.91τ 进入 2% 误差带，经过 5τ 达到 99.3%。
      改变输出观测节点即可构成一阶低通（积分）或高通（微分）滤波器，截止频率 fc = 1/(2πτ)。
    </>,
    <>
      <strong>二阶 RLC 串联与并联电路</strong>的特征方程为 s² + 2αs + ω₀² = 0，其中固有谐振角频率{' '}
      <strong>ω₀ = 1/√(LC)</strong>，阻尼比 <strong>ζ = α/ω₀</strong>。当 ζ &gt; 1 时为<strong>过阻尼</strong>（双实极点，无超调）；
      ζ = 1 时为<strong>临界阻尼</strong>（二重实极点，最快无超调响应）；0 &lt; ζ &lt; 1 时为<strong>欠阻尼</strong>
      （共轭复极点，产生衰减振荡与超调 Mp）；当 R = 0（串联）时 ζ = 0，进入<strong>无损等幅振荡</strong>，电场能 ½CvC² 与磁场能 ½LiL² 周期性互换且总能量守恒。
    </>,
    <>
      在<strong>正弦稳态激励</strong>下，利用相量法可将微分方程转化为复代数方程。串联 RLC 在谐振频率 f₀ 处感抗 ω₀L 与容抗 1/(ω₀C) 相互抵消，
      输入阻抗 |Z| 达到最小值 R，电流与电源同相（功率因数 cosφ = 1），电容与电感电压幅值放大 Q 倍；并联 RLC 谐振回路在 f₀ 处呈高阻态，
      端口电压与电源同相。通过选择不同输出节点（R、C、L、L+C），同一电路即可实现带通、低通、高通与带阻四种滤波特性。
    </>,
    <>
      本仿真引擎在时域采用<strong>固定步长四阶 Runge–Kutta（RK4）</strong>并在方波/脉冲/三角波等分段线性激励的跳变断点处精确分段，
      遇到强刚性参数组合时自动切换为<strong>精确指数积分</strong>；同时同步追踪闭合解析解，实时展示数值误差，确保工程级仿真精度。
    </>,
  ],
  formulas: [
    {
      tex: 'v_C(t) = E\\left(1 - e^{-t/\\tau}\\right), \\quad \\tau = RC \\;(\\text{RC}), \\quad \\tau = \\frac{L}{R} \\;(\\text{RL})',
      desc: '一阶 RC / RL 零状态阶跃响应；t = τ 时达到稳态值的 1 − 1/e ≈ 63.21%',
    },
    {
      tex: 'L C \\frac{d^2 v_C}{dt^2} + R C \\frac{d v_C}{dt} + v_C = v_s(t)',
      desc: 'RLC 串联电路以电容电压为输出的标准二阶微分方程',
    },
    {
      tex: 'f_0 = \\frac{1}{2\\pi\\sqrt{LC}}, \\quad \\zeta_{\\text{ser}} = \\frac{R}{2}\\sqrt{\\frac{C}{L}}, \\quad \\zeta_{\\text{par}} = \\frac{1}{2R}\\sqrt{\\frac{L}{C}}',
      desc: '二阶 RLC 谐振频率 f₀ 与串联/并联阻尼比 ζ（临界阻尼条件 ζ = 1）',
    },
    {
      tex: 'Q = \\frac{1}{2\\zeta}, \\quad \\mathrm{BW} = f_2 - f_1 = \\frac{f_0}{Q} = \\frac{\\alpha}{\\pi}',
      desc: '品质因数 Q 与 −3 dB 通频带宽度 BW（Q 越高，选频特性越尖锐）',
    },
    {
      tex: 'M_p = \\exp\\!\\left(-\\frac{\\pi\\zeta}{\\sqrt{1-\\zeta^2}}\\right), \\quad t_p = \\frac{\\pi}{\\omega_0\\sqrt{1-\\zeta^2}}',
      desc: '欠阻尼二阶系统（0 < ζ < 1）阶跃响应的超调量 Mp 与峰值时间 tp',
    },
    {
      tex: 'Z_{\\text{ser}}(j\\omega) = R + j\\!\\left(\\omega L - \\frac{1}{\\omega C}\\right), \\quad H(j\\omega) = \\frac{\\dot{V}_{\\text{out}}}{\\dot{V}_s}',
      desc: '正弦稳态复阻抗与网络电压传递函数（决定伯德图幅频与相频特性）',
    },
    {
      tex: 'S = V_{\\mathrm{rms}} I_{\\mathrm{rms}}, \\quad P = S\\cos\\varphi, \\quad Q_{\\mathrm{var}} = S\\sin\\varphi, \\quad \\cos\\varphi = \\frac{P}{S}',
      desc: '正弦稳态视在功率 S、有功功率 P、无功功率 Q 与功率因数 cosφ',
    },
    {
      tex: 'W(t) = W_C(t) + W_L(t) = \\frac{1}{2}C v_C^2(t) + \\frac{1}{2}L i_L^2(t)',
      desc: '电路瞬时电磁总储能；无损 LC 自由振荡（R = 0）时 W(t) 严格守恒',
    },
  ],
  steps: [
    '选择「RC 串联」拓扑与「直流阶跃」激励，设置 R = 1 kΩ、C = 1 µF（τ = 1 ms），点击「重置」观察 vC(t) 充电曲线与解析解虚线重合，核对读数面板中的 τ 与数值误差（应 < 10⁻⁵）。',
    '在 RC 电路中将激励切换为「方波」，依次增大和减小 R·C 时间常数，切换输出节点为 vC（低通/积分）和 vR（高通/微分），观察方波波形如何演变为三角波或尖脉冲。',
    '切换至「RLC 串联」拓扑与「直流阶跃」激励，保持 L = 10 mH、C = 1 µF，分别点击快捷预设或拖动 R 滑块，对比过阻尼（R = 500 Ω）、临界阻尼（点击「设为临界阻尼」R = 200 Ω）和欠阻尼（R = 40 Ω）的波形与阻尼状态徽章。',
    '在欠阻尼状态下记录超调量 Mp 与谐振频率 f₀，切换至「瞬时储能与功率」视图，观察电场能 wC 与磁场能 wL 交替转换并在电阻上耗散衰减的过程。',
    '点击「无损 LC 振荡」预设（R = 0 Ω，初始电荷释放），观察总储能曲线 wC + wL 保持水平直线，验证无阻尼 LC 回路的能量守恒。',
    '切回有阻尼 RLC 串联（如 R = 30 Ω），将激励切换为「正弦波」并点击「设为 f₀」，观察右侧旋转相量图中 VL 与 VC 等大反向抵消、VR 与 Vs 重合、功率因数 cosφ = 1，同时在伯德图与阻抗曲线上验证谐振峰与阻抗极小值。',
    '切换至「RLC 并联」拓扑，观察谐振点处阻抗 |Z|(f) 呈现极大值峰、LC 支路电流远大于总电流的并联谐振现象；最后点击右上角「保存记录」或「导出 CSV」留存实验数据。',
  ],
  params: [
    { name: '电路拓扑', symbol: '—', unit: '—', range: 'RC / RL / RLC 串 / RLC 并', desc: '切换一阶或二阶电路结构，自动更新原理图、状态方程与特征参数' },
    { name: '输出观测节点', symbol: 'V_{\\text{out}}', unit: 'V', range: 'vR / vL / vC / vL+vC / vLC', desc: '决定传递函数 H(jω)、伯德图及主要输出读数的测量端' },
    { name: '电阻', symbol: 'R', unit: 'Ω', range: '0 ~ 100 kΩ', desc: '决定能量耗散速率与系统阻尼比；RLC 串联支持 R = 0 无损模式' },
    { name: '电感', symbol: 'L', unit: 'H', range: '10 µH ~ 1 H', desc: '磁场储能元件，与 C 共同决定谐振频率 f₀ = 1/(2π√LC)' },
    { name: '电容', symbol: 'C', unit: 'F', range: '1 nF ~ 1 mF', desc: '电场储能元件，影响时间常数 τ 与谐振频率 f₀' },
    { name: '激励波形', symbol: 'v_s(t)', unit: '—', range: '阶跃 / 正弦 / 方波 / 脉冲 / 三角', desc: '激励电压源类型；阶跃模式下可直接点击原理图开关 S 切换充放电' },
    { name: '激励幅值', symbol: 'A / E', unit: 'V', range: '0.5 ~ 20 V', desc: '阶跃电平 E 或周期波峰值幅值' },
    { name: '激励频率', symbol: 'f', unit: 'Hz', range: '10 Hz ~ 100 kHz', desc: '周期激励源频率，同时在伯德图、阻抗图与相量图中实时标定工作点' },
    { name: '占空比', symbol: 'D', unit: '%', range: '5% ~ 95%', desc: '方波与脉冲激励的高电平时间占比' },
    { name: '仿真倍率', symbol: '—', unit: '×', range: '0.1× ~ 4×', desc: '控制实时动画推进速度（相对当前时间窗）' },
  ],
  questions: [
    '在 RLC 串联电路中，增大电阻 R 会使阻尼比 ζ 和品质因数 Q 如何变化？而在 RLC 并联电路中结论为何恰好相反？',
    '为什么串联谐振（f = f₀）时电感电压 |VL| 与电容电压 |VC| 可能远大于电源电压 |Vs|？这是否违背能量守恒？',
    '比较 RC 低通电路在方波激励下 τ ≪ T 与 τ ≫ T 两种极端情况的输出波形特征，说明其作为“积分器”的条件。',
    '当 L 与 C 跨度极大导致特征根模相差悬殊（刚性系统）时，经典显式 RK4 为何可能失稳？指数积分是如何解决该问题的？',
  ],
};
