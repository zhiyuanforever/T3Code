import type { ExperimentDoc } from '@/components/LabPage';

export const filterDoc: ExperimentDoc = {
  objective: [
    '理解 z 变换、系统函数 H(z) 与差分方程之间的关系，掌握由零极点分布判断滤波器频率特性与稳定性的方法。',
    '掌握窗函数法设计线性相位 FIR 滤波器的步骤，比较矩形窗、汉宁窗、汉明窗、布莱克曼窗与凯泽窗对过渡带宽和阻带衰减的影响。',
    '掌握巴特沃斯、切比雪夫 I 型 IIR 滤波器的设计流程：模拟原型 → 频率变换 → 频率预畸变 → 双线性变换，理解二阶节（SOS）级联实现的数值优势。',
    '会读取并解释幅频、相频、群延迟、冲激/阶跃响应等特性曲线，能测量 −3 dB 截止频率、通带纹波与阻带衰减等设计指标。',
    '通过实时滤波演示，观察工频干扰、高频干扰与白噪声被抑制的过程，定量评估滤波前后的信噪比（SNR）改善。',
  ],
  principle: [
    <>
      <strong>z 变换与差分方程。</strong>离散时间线性时不变系统可用常系数差分方程描述：
      y[n] = Σ b<sub>k</sub>x[n−k] − Σ a<sub>k</sub>y[n−k]（a<sub>0</sub>=1）。对两边取 z 变换得到系统函数 H(z)=B(z)/A(z)，
      其分子多项式的根为<strong>零点</strong>，分母多项式的根为<strong>极点</strong>。令 z=e<sup>jω</sup>（ω=2πf/f<sub>s</sub>）即得频率响应
      H(e<sup>jω</sup>)：某频率靠近零点则增益下降，靠近极点则增益升高。因果系统稳定的充要条件是<strong>全部极点位于单位圆内</strong>。
    </>,
    <>
      <strong>FIR 与窗函数法。</strong>FIR 滤波器 A(z)=1，只有原点处的极点，永远稳定。理想低通的冲激响应为无限长的 sinc 函数
      h<sub>d</sub>[n]=2f<sub>c</sub>/f<sub>s</sub>·sinc(2f<sub>c</sub>(n−α)/f<sub>s</sub>)，截断成 N+1 点并乘以窗函数 w[n] 即得可实现的滤波器。
      截断在频域相当于与窗谱卷积，主瓣宽度决定<strong>过渡带宽</strong>，旁瓣高度决定<strong>阻带衰减</strong>（吉布斯现象）：矩形窗过渡带最窄但阻带仅约
      21 dB；汉宁、汉明、布莱克曼窗阻带依次加深（约 44、53、74 dB）但过渡带变宽；凯泽窗通过参数 β 在两者之间连续折中。
      当系数满足对称 h[n]=h[N−n] 时滤波器具有<strong>严格线性相位</strong>，群延迟恒为 N/2 个采样点，波形无相位失真。高通、带阻必须用偶数阶（I 型）。
      滑动平均是最简单的 FIR 低通，其零点均匀分布在单位圆上的 f=k·f<sub>s</sub>/M 处。
    </>,
    <>
      <strong>IIR 模拟原型。</strong>巴特沃斯滤波器 |H(jΩ)|²=1/(1+(Ω/Ω<sub>c</sub>)<sup>2n</sup>) 在通带内“最大平坦”、单调下降，
      截止频率处恒为 −3.01 dB，极点均匀分布在 s 平面左半圆上。切比雪夫 I 型 |H(jΩ)|²=1/(1+ε²T<sub>n</sub>²(Ω/Ω<sub>p</sub>))
      利用切比雪夫多项式在通带内产生等纹波（纹波 R<sub>p</sub> dB），换来更陡峭的过渡带，极点分布在椭圆上。
      归一化低通原型经过 s 域<strong>频率变换</strong>可得到低通、高通、带通（s→(s²+Ω<sub>0</sub>²)/(B·s)）与带阻滤波器，带通/带阻阶数加倍。
    </>,
    <>
      <strong>双线性变换与频率预畸变。</strong>双线性变换 s=2f<sub>s</sub>(1−z<sup>−1</sup>)/(1+z<sup>−1</sup>) 把整个 s 左半平面一一映射到单位圆内部，
      因此稳定的模拟滤波器必然得到稳定的数字滤波器，且不会产生频谱混叠。代价是频率轴的非线性压缩：Ω=2f<sub>s</sub>·tan(ω/2)。
      为使数字截止频率准确落在指定的 f<sub>c</sub>，设计模拟原型前必须先做<strong>预畸变</strong> Ω<sub>c</sub>=2f<sub>s</sub>·tan(πf<sub>c</sub>/f<sub>s</sub>)。
      本实验全部变换在零极点增益（ZPK）域完成：z=(2f<sub>s</sub>+s)/(2f<sub>s</sub>−s)，模拟零点不足的部分映射到 z=−1。
    </>,
    <>
      <strong>二阶节级联（SOS）。</strong>高阶 IIR 若展开成直接型 b、a 多项式，系数的微小舍入误差会使靠近单位圆的极点大幅移动，甚至导致不稳定。
      将共轭极点对与就近的零点对组合成二阶节 H<sub>i</sub>(z)=(b<sub>0i</sub>+b<sub>1i</sub>z<sup>−1</sup>+b<sub>2i</sub>z<sup>−2</sup>)/(1+a<sub>1i</sub>z<sup>−1</sup>+a<sub>2i</sub>z<sup>−2</sup>) 并级联，
      每节只涉及一对根，数值精度高、易于定点实现，是工程中 IIR 滤波器的标准结构。本实验的频率响应与实时滤波均按 SOS 级联计算。
    </>,
    <>
      <strong>滤波效果评估。</strong>实时演示中输入 x=s+v，s 为有用正弦信号，v 为 50 Hz 工频、高频正弦与高斯白噪声之和。
      由于系统是线性的，可分别把 s 与 v 送入同一滤波器得到 y<sub>s</sub> 与 y<sub>v</sub>，输出信噪比 SNR<sub>out</sub>=10lg(P<sub>ys</sub>/P<sub>yv</sub>)。
      理论上正弦分量功率按 |H(e<sup>jω</sup>)|² 缩放，白噪声功率按噪声增益 Σh²[n]（帕塞瓦尔定理）缩放，可与实测值对照。
    </>,
  ],
  formulas: [
    { tex: 'y[n]=\\sum_{k=0}^{M} b_k\\,x[n-k]-\\sum_{k=1}^{N} a_k\\,y[n-k]', desc: '线性常系数差分方程（a₀ = 1），FIR 时所有 a_k = 0。' },
    { tex: 'H(z)=\\frac{\\sum_{k=0}^{M} b_k z^{-k}}{1+\\sum_{k=1}^{N} a_k z^{-k}}=k\\,\\frac{\\prod_i (1-z_i z^{-1})}{\\prod_i (1-p_i z^{-1})}', desc: 'z 变换得到的系统函数及其零极点增益（ZPK）形式。' },
    { tex: 'H(e^{j\\omega})=H(z)\\big|_{z=e^{j\\omega}},\\quad \\omega=\\frac{2\\pi f}{f_s}', desc: '频率响应：在单位圆上求值，幅频 |H|、相频 ∠H。' },
    { tex: '\\tau_g(\\omega)=-\\frac{d\\varphi(\\omega)}{d\\omega}=\\mathrm{Re}\\!\\left\\{\\frac{\\sum k b_k e^{-j\\omega k}}{B}\\right\\}-\\mathrm{Re}\\!\\left\\{\\frac{\\sum k a_k e^{-j\\omega k}}{A}\\right\\}', desc: '群延迟（单位：采样点），表示各频率分量包络的延迟时间。' },
    { tex: 'h[n]=w[n]\\cdot 2\\frac{f_c}{f_s}\\,\\mathrm{sinc}\\!\\left(2\\frac{f_c}{f_s}\\left(n-\\frac{N}{2}\\right)\\right),\\ n=0,\\dots,N', desc: '窗函数法低通 FIR；高通 = δ[n−N/2] − 低通，带通 = 低通(f₂) − 低通(f₁)。' },
    { tex: 'w_{\\mathrm{Hamming}}[n]=0.54-0.46\\cos\\frac{2\\pi n}{N},\\quad w_{\\mathrm{Kaiser}}[n]=\\frac{I_0\\!\\left(\\beta\\sqrt{1-(2n/N-1)^2}\\right)}{I_0(\\beta)}', desc: '汉明窗与凯泽窗；I₀(x)=Σ[(x/2)^k/k!]² 为零阶修正贝塞尔函数。' },
    { tex: '|H_B(j\\Omega)|^2=\\frac{1}{1+(\\Omega/\\Omega_c)^{2n}},\\qquad |H_C(j\\Omega)|^2=\\frac{1}{1+\\varepsilon^2T_n^2(\\Omega/\\Omega_p)}', desc: '巴特沃斯与切比雪夫 I 型模拟原型，ε = √(10^{Rp/10} − 1)。' },
    { tex: 'p_k=-\\sinh\\mu\\,\\sin\\theta_k+j\\cosh\\mu\\,\\cos\\theta_k,\\quad \\mu=\\frac{1}{n}\\mathrm{asinh}\\frac{1}{\\varepsilon},\\ \\theta_k=\\frac{(2k-1)\\pi}{2n}', desc: '切比雪夫 I 型原型极点（巴特沃斯极点为 e^{jπ(2k+n−1)/(2n)}）。' },
    { tex: 's=2f_s\\,\\frac{1-z^{-1}}{1+z^{-1}}\\quad\\Longleftrightarrow\\quad z=\\frac{2f_s+s}{2f_s-s}', desc: '双线性变换：s 左半平面映射到 z 平面单位圆内，保持稳定性。' },
    { tex: '\\Omega_c=2f_s\\tan\\!\\left(\\frac{\\pi f_c}{f_s}\\right)', desc: '频率预畸变：抵消双线性变换 Ω = 2f_s·tan(ω/2) 的频率压缩，保证数字截止频率准确。' },
    { tex: 'H(z)=\\prod_{i=1}^{L}\\frac{b_{0i}+b_{1i}z^{-1}+b_{2i}z^{-2}}{1+a_{1i}z^{-1}+a_{2i}z^{-2}}', desc: '二阶节（SOS）级联形式，L = ⌈N/2⌉。' },
    { tex: '\\mathrm{SNR}=10\\lg\\frac{P_s}{P_v},\\quad P_{v,\\mathrm{out}}=\\sum_i\\frac{A_i^2|H(e^{j\\omega_i})|^2}{2}+\\sigma^2\\sum_n h^2[n]', desc: '信噪比与理论输出噪声功率（正弦干扰 + 白噪声）。' },
  ],
  steps: [
    '保持默认参数（IIR 巴特沃斯 6 阶低通，f_c = 25 Hz，f_s = 1000 Hz），观察幅频曲线：读取“−3 dB 截止（实测）”，验证其等于设定截止频率，DC 增益为 0 dB。',
    '将阶数从 1 逐步增加到 10，观察过渡带变陡、阻带衰减增大，同时群延迟峰值增大、冲激响应拖尾变长；在零极点图中观察极点向单位圆靠近。',
    '切换为切比雪夫 I 型，调节通带纹波 R_p（0.1 ~ 3 dB），在线性幅度刻度下观察等纹波现象，对比相同阶数下巴特沃斯与切比雪夫的过渡带陡度和群延迟。',
    '切换到 FIR 窗函数法，固定阶数（如 64），依次选择矩形窗、汉宁窗、汉明窗、布莱克曼窗，记录阻带衰减与过渡带宽；再选凯泽窗改变 β，观察二者的折中关系。',
    '观察 FIR 系数表的对称性与相频曲线的线性特征，验证群延迟恒为 N/2 个采样点；将带型改为高通，注意奇数阶会被自动调整为偶数阶。',
    '分别设计带通、带阻滤波器（如以 50 Hz 为中心的带阻陷波器），观察零点在单位圆上的位置与幅频曲线凹陷的对应关系。',
    '在“实时滤波演示”中打开工频、高频与白噪声干扰，比较滤波前后的时域波形和频谱，读取输入/输出 SNR 与 SNR 改善量，并与理论值对照；注意输出相对输入的延迟。',
    '把有用信号频率调到阻带内，观察输出信号被衰减、SNR 反而下降的现象；保存实验记录并导出频响数据与系数 CSV。',
  ],
  params: [
    { name: '滤波器类别', unit: '—', range: 'FIR / IIR', desc: 'FIR 只有零点（极点在原点），可严格线性相位；IIR 有反馈，阶数低、选择性强但相位非线性。' },
    { name: 'FIR 设计方法', unit: '—', range: '窗函数法 / 滑动平均', desc: '窗函数法按理想响应截断加窗；滑动平均为 M 点等权平均。' },
    { name: '窗函数', symbol: 'w[n]', unit: '—', range: '矩形/汉宁/汉明/布莱克曼/凯泽', desc: '决定过渡带宽与阻带衰减的折中。' },
    { name: '凯泽窗参数', symbol: '\\beta', unit: '—', range: '0 ~ 14', desc: 'β 越大旁瓣越低、阻带越深，但主瓣越宽、过渡带越宽；β=0 即矩形窗。' },
    { name: 'FIR 阶数', symbol: 'N', unit: '—', range: '2 ~ 128', desc: '系数个数 N+1，群延迟 N/2 采样点；高通/带阻自动取偶数。' },
    { name: '滑动平均点数', symbol: 'M', unit: '点', range: '2 ~ 64', desc: '第一零点位于 f_s/M。' },
    { name: 'IIR 类型', unit: '—', range: '巴特沃斯 / 切比雪夫 I 型', desc: '巴特沃斯通带最平坦；切比雪夫 I 型通带等纹波、过渡带更陡。' },
    { name: 'IIR 原型阶数', symbol: 'n', unit: '—', range: '1 ~ 10', desc: '低通/高通实际阶数为 n，带通/带阻为 2n。' },
    { name: '通带纹波', symbol: 'R_p', unit: 'dB', range: '0.1 ~ 3', desc: '切比雪夫 I 型通带内增益在 0 与 −R_p dB 之间波动。' },
    { name: '带型', unit: '—', range: '低通/高通/带通/带阻', desc: '带通、带阻需设定下、上边界频率。' },
    { name: '采样率', symbol: 'f_s', unit: 'Hz', range: '1000 ~ 8000', desc: '奈奎斯特频率 f_s/2 为可设计的最高频率。' },
    { name: '截止 / 下边界频率', symbol: 'f_1', unit: 'Hz', range: '1 ~ f_s/2', desc: 'IIR 为通带边缘（巴特沃斯 −3 dB 点）；窗函数 FIR 为过渡带中点（约 −6 dB）。' },
    { name: '上边界频率', symbol: 'f_2', unit: 'Hz', range: 'f_1 ~ f_s/2', desc: '带通/带阻的上边界。' },
    { name: '评估过渡带宽', symbol: '\\Delta f', unit: 'Hz', range: '1 ~ f_s/4', desc: '测量通带纹波、阻带衰减时划分通带/阻带所用的过渡带宽度。' },
    { name: '幅度刻度 / 频率轴', unit: '—', range: 'dB/线性，对数/线性', desc: '图表显示方式，不影响设计。' },
    { name: '有用信号', symbol: 'f_0,\\ A_0', unit: 'Hz, V', range: '0.5 ~ f_s/2', desc: '演示用正弦信号的频率与幅值。' },
    { name: '工频干扰', symbol: 'A_{50}', unit: 'V', range: '50/60 Hz, 0 ~ 2 V', desc: '电网耦合的工频正弦干扰。' },
    { name: '高频干扰', symbol: 'f_h,\\ A_h', unit: 'Hz, V', range: '—', desc: '开关电源等引入的高频正弦干扰。' },
    { name: '白噪声', symbol: '\\sigma', unit: 'V', range: '0 ~ 1 V', desc: '零均值高斯白噪声标准差。' },
    { name: '时间窗 / 播放速度', unit: 's, ×', range: '0.1 ~ 2 s, 0.1 ~ 1×', desc: '实时波形显示宽度与仿真推进速度。' },
  ],
  questions: [
    '为什么双线性变换不会产生频谱混叠，而冲激响应不变法会？预畸变只能保证哪些频率点准确？',
    '相同的过渡带与阻带指标下，FIR 与 IIR 所需阶数相差多少？各自的优缺点是什么？',
    '为什么窗函数法设计的 FIR 在截止频率处约为 −6 dB，而巴特沃斯 IIR 为 −3 dB？',
    '高阶 IIR 直接型实现可能出现什么问题？SOS 级联如何缓解？节的排列顺序有何讲究？',
    '若需要在 1 kHz 采样下去除 50 Hz 工频而不影响 45 Hz 附近信号，你会如何选择滤波器类型和参数？',
  ],
};
