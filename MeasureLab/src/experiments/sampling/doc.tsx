import type { ExperimentDoc } from '@/components/LabPage';

export const samplingDoc: ExperimentDoc = {
  objective: [
    '理解奈奎斯特—香农（Nyquist–Shannon）采样定理，掌握无失真采样所需的最低采样率条件。',
    '观察欠采样导致的频率混叠（Aliasing）现象，验证混叠频率折叠公式与偶数奈奎斯特区频谱倒置规律。',
    '对比零阶保持（ZOH）、线性插值与 sinc 理想插值的信号重建精度及误差特性。',
    '理解模拟抗混叠低通滤波器（AAF）在采样前抑制高于 f_s/2 频谱分量的作用。',
    '掌握 ADC 均匀量化的量化步长、量化误差分布及理论信噪比 SQNR = 6.02N + 1.76 dB 的验证方法。',
  ],
  principle: [
    <>
      <strong>奈奎斯特—香农采样定理。</strong>对于最高频率为 f<sub>max</sub> 的严格带限连续信号 x(t)，若以采样频率
      f<sub>s</sub> &gt; 2f<sub>max</sub> 进行等间隔采样（采样周期 T<sub>s</sub> = 1/f<sub>s</sub>），则采样序列 x[n] = x(nT<sub>s</sub>)
      完整保留了原信号的全部信息，可以通过理想低通滤波器（时域等价于 sinc 插值）无失真地重建原始信号。临界频率 f<sub>N</sub> = f<sub>s</sub>/2
      称为<strong>奈奎斯特频率</strong>（折叠频率）。
    </>,
    <>
      <strong>频率混叠与频谱折叠。</strong>时域理想冲激采样在频域表现为原信号频谱以 f<sub>s</sub> 为周期无限延拓，在
      k·f<sub>s</sub> ± f 处产生镜像谱。当输入频率 f &gt; f<sub>s</sub>/2 时，相邻周期的频谱发生重叠，高频分量会“折返”到第一奈奎斯特区
      [0, f<sub>s</sub>/2] 内，伪装成低频分量 f<sub>alias</sub> = |f − k·f<sub>s</sub>|，这种不可逆失真称为<strong>混叠</strong>。
      当信号落在偶数奈奎斯特区（如 (f<sub>s</sub>/2, f<sub>s</sub>)）时，折返后的频率随原频率升高而降低，且相位发生反转（频谱倒置）。
    </>,
    <>
      <strong>抗混叠滤波器（AAF）。</strong>实际信号往往含有高于 f<sub>s</sub>/2 的谐波或高频干扰。在 ADC 采样前串接模拟低通滤波器（本实验采用
      n 阶巴特沃斯滤波器），可有效衰减高于截止频率 f<sub>c</sub> 的高频成分，防止其混叠落入有用通带。工程上通常取 f<sub>c</sub> ≈ 0.35~0.45 f<sub>s</sub>，
      并根据阻带衰减需求选择滤波器阶数与过采样倍率。
    </>,
    <>
      <strong>信号重建对比。</strong>从离散样点恢复连续波形的三种典型方法各有特点：<strong>零阶保持（ZOH）</strong>将采样值保持一个周期，
      硬件最简单但呈现阶梯状，频域具有 sinc(f/f<sub>s</sub>) 滚降与大量高频镜像；<strong>线性插值</strong>用折线连接相邻样点，误差按
      O((ωT<sub>s</sub>)²) 减小；<strong>sinc 理想插值</strong>（Whittaker–Shannon 内插公式）对应理想砖墙低通滤波，对满足采样定理的带限信号可实现极高精度重建。
    </>,
    <>
      <strong>ADC 均匀量化与 SQNR。</strong>N 位双极性 ADC（量程 ±V<sub>ref</sub>）共有 2<sup>N</sup> 个量化电平，量化步长
      Δ = 2V<sub>ref</sub>/2<sup>N</sup>。在未饱和且输入信号充分激励量化级时，量化误差 e<sub>q</sub> = Q(x) − x 近似在
      [−Δ/2, +Δ/2] 上均匀分布，量化噪声功率为 P<sub>q</sub> = Δ²/12。对于满量程正弦波（幅值 V<sub>ref</sub>，功率 V<sub>ref</sub>²/2），
      理论量化信噪比为 SQNR = 6.02N + 1.76 dB，即每增加 1 bit 量化位数，信噪比提升约 6.02 dB。
    </>,
  ],
  formulas: [
    {
      tex: 'f_s > 2 f_{\\max}, \\quad f_N = \\frac{f_s}{2}',
      desc: '奈奎斯特—香农采样定理：采样率必须严格大于信号最高频率的两倍，f_N 为奈奎斯特频率。',
    },
    {
      tex: 'f_{\\text{alias}} = \\left| f - k\\,f_s \\right|, \\quad k = \\operatorname{round}\\!\\left(\\frac{f}{f_s}\\right)',
      desc: '混叠频率折叠公式：任意频率 f 经采样后折返到第一奈奎斯特区 [0, f_s/2] 的表观频率。',
    },
    {
      tex: '\\hat{x}(t) = \\sum_{k=-\\infty}^{\\infty} x(kT_s)\\,\\operatorname{sinc}\\!\\left(\\frac{t - kT_s}{T_s}\\right), \\quad \\operatorname{sinc}(u)=\\frac{\\sin(\\pi u)}{\\pi u}',
      desc: 'Whittaker–Shannon 理想插值（sinc 重建）公式，对应频域理想低通滤波。',
    },
    {
      tex: 'e_{\\text{ZOH,rms}} \\approx \\frac{A\\omega T_s}{\\sqrt{6}}, \\quad |e_{\\text{lin}}(t)| \\le \\frac{A(\\omega T_s)^2}{8}',
      desc: '高过采样比下零阶保持的均方根误差与线性插值的最大幅值误差上界。',
    },
    {
      tex: '|H(f)| = \\frac{1}{\\sqrt{1 + (f/f_c)^{2n}}}',
      desc: 'n 阶巴特沃斯抗混叠低通滤波器的幅频响应，阻带衰减斜率为 −20n dB/十倍频。',
    },
    {
      tex: '\\Delta = \\frac{2V_{\\text{ref}}}{2^N}, \\quad P_q = \\frac{\\Delta^2}{12}',
      desc: 'N 位双极性 ADC 的最低有效位步长（LSB）与均匀量化噪声功率。',
    },
    {
      tex: '\\mathrm{SQNR} = 10\\lg\\frac{P_s}{P_q} = 6.02N + 1.76\\ \\text{dB}',
      desc: '满量程正弦波的理论量化信噪比（每增加 1 bit 提升 6.02 dB）。',
    },
  ],
  steps: [
    '点击“正常过采样”预设（f₁ = 120 Hz, f_s = 1000 Hz），观察离散采样点与原连续波形的吻合度，确认第一奈奎斯特区无混叠。',
    '依次切换重建方式（零阶保持 ZOH → 线性插值 → sinc 理想插值），观察时域重建波形平滑度与重建误差 RMS 读数的显著下降。',
    '点击“欠采样混叠”预设（f₁ = 850 Hz, f_s = 1000 Hz），观察采样点恰好落在 150 Hz 的混叠正弦曲线上，并在频谱折叠图中查看第 2 奈奎斯特区向 150 Hz 折返的过程。',
    '缓慢拖动采样率 f_s 滑块，观察 f_s = 2f₁（临界采样）附近重建误差的突变，以及原信号进入不同奈奎斯特区时的频谱倒置提示。',
    '点击“双频抗混叠”预设（f₁ = 150 Hz 有用信号 + f₂ = 820 Hz 高频干扰），先关闭抗混叠滤波器观察 820 Hz 混叠到 180 Hz；再开启抗混叠滤波器（f_c = 0.45 f_s，4 阶），对比滤波前后频谱与重建波形。',
    '开启 ADC 量化，将量化位数 N 从 16 bit 逐步降至 3 bit、2 bit，观察量化误差波形 e_q(t) 的 ±Δ/2 锯齿边界，以及实测 SQNR 与理论值 6.02N + 1.76 dB 的一致性。',
    '切换到“SQNR vs 位数”视图验证 6.02 dB/bit 斜率；开启“实时动画”观察连续采样过程，最后点击“导出 CSV”或“保存记录”。',
  ],
  params: [
    { name: '主信号频率', symbol: 'f_1', unit: 'Hz', range: '20 ~ 2500', desc: '第一路正弦输入信号频率' },
    { name: '主信号幅值', symbol: 'A_1', unit: 'V', range: '0.1 ~ 2.0', desc: '第一路正弦峰值幅值' },
    { name: '主信号相位', symbol: '\\varphi_1', unit: '°', range: '−180 ~ 180', desc: '第一路正弦初相位' },
    { name: '第二分量频率 / 幅值', symbol: 'f_2, A_2', unit: 'Hz, V', range: '20 ~ 2500 Hz', desc: '可选的高频干扰或双音测试分量' },
    { name: '采样率', symbol: 'f_s', unit: 'Hz', range: '200 ~ 4000', desc: 'ADC 每秒采样点数，决定奈奎斯特频率 f_s/2' },
    { name: '抗混叠滤波器', symbol: 'f_c, n', unit: 'Hz, 阶', range: '50 ~ 2000 Hz, 1~8 阶', desc: '采样前的巴特沃斯模拟低通滤波器开关、截止频率与阶数' },
    { name: '重建方式', desc: '零阶保持（ZOH）、线性插值或 sinc 理想插值' },
    { name: 'ADC 量化位数', symbol: 'N', unit: 'bit', range: '1 ~ 16', desc: '均匀量化器的有效分辨率位数' },
    { name: 'ADC 满量程', symbol: '\\pm V_{\\text{ref}}', unit: 'V', range: '0.5 ~ 3.0', desc: '双极性 ADC 输入量程，超过将发生饱和削波' },
    { name: '实时动画 / 速度', unit: '×', range: '0.1 ~ 2.0', desc: '实时推进采样观测窗口，动态演示采样与重建过程' },
  ],
  questions: [
    '当采样率恰好等于 2f₁（临界采样）时，能否总能准确恢复原正弦信号？改变初相位 φ₁ 到 0° 和 90° 观察采样点发生了什么？',
    '为何信号落在第 2 奈奎斯特区 (f_s/2, f_s) 时会出现“频谱倒置”？这在带通采样（欠采样接收机）中有何应用？',
    '为什么实际系统中抗混叠滤波器的截止频率不能正好设为 f_s/2，而通常需要留出过渡带（如 0.4 f_s）？',
    '当输入信号幅值大于 V_ref 发生削波，或远小于 V_ref 时，实测 SQNR 为何会偏离 6.02N + 1.76 dB？',
    '在相同采样率下，零阶保持、线性插值和 sinc 插值的重建误差随过采样比 f_s/f₁ 如何变化？',
  ],
};
