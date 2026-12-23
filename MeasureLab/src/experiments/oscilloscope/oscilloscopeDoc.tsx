import type { ExperimentDoc } from '@/components/LabPage';

export const OSCILLOSCOPE_DOC: ExperimentDoc = {
  objective: [
    '掌握多通道任意波形发生器（AWG）的参数配置方法，理解正弦、方波、三角、锯齿、脉冲、白噪声及 AM/FM 调制信号的时域与频域特征。',
    '熟悉数字存储示波器（DSO）的垂直系统（V/div、耦合方式、反相、带宽限制）、水平系统（1-2-5 时基、采样率、水平延迟）与触发系统的工作原理。',
    '学会使用自动测量与手动光标（时间光标 Δt、电压光标 ΔV）精确测定信号幅值、有效值、频率、占空比及上升时间。',
    '掌握 MATH 通道波形运算、FFT 实时频谱分析与 XY 李萨如图形法测量两路信号相位差与频率比。',
  ],
  principle: [
    <>
      <strong>数字存储示波器（DSO）信号链：</strong>输入电压首先经过前端模拟调理电路——包括 <strong>DC/AC/GND 耦合选择</strong>（AC 耦合为截止频率 10 Hz 的一阶高通滤波器，用于隔离直流分量）、<strong>带宽限制</strong>（一阶 RC 低通滤波器，用于抑制高频噪声）与通道反相；随后由 <strong>8 位高速 ADC</strong>（满量程 10 div，±5 div 削波）以采样间隔 <span className="mono">Ts = (s/div)/100</span> 数字化并存入环形采集存储器。
    </>,
    <>
      <strong>带滞回的边沿触发与亚采样对齐：</strong>为使周期波形稳定静止地显示在屏幕上，示波器持续监测触发源通道。上升沿触发要求信号先低于 <code>L − H</code>（武装），再越过触发电平 <code>L</code>；通过相邻两采样点的线性插值求出亚采样级精确触发时刻 <code>t_trig</code>，消除显示抖动。支持<strong>自动（Auto）</strong>、<strong>常规（Normal）</strong>与<strong>单次（Single）</strong>三种触发模式。
    </>,
    <>
      <strong>多通道任意波形发生器（AWG）：</strong>4 路独立通道均可输出正弦、方波、三角波、锯齿波、脉冲、白噪声与直流信号，并可叠加 <strong>AM 调幅</strong>、<strong>FM 调频</strong>及<strong>加性高斯白噪声</strong>。示波器内置的 <strong>AUTOSET</strong> 功能通过跨十倍程探测自动估测信号主频与峰峰值，一键匹配最佳时基、垂直灵敏度与触发电平。
    </>,
    <>
      <strong>自动测量与 FFT 频谱分析：</strong>自动测量依据 IEEE 181 脉冲参数规范，自动区分平顶波形（方波/脉冲）与连续波形，在整周期内积分求取平均值与有效值，利用 50% 电平滞回穿越测频与占空比，利用 10%→90% 电平计算上升/下降时间。FFT 视图对采集波形加窗（汉宁/汉明/布莱克曼/平顶/矩形窗）并做相干增益修正，实时呈现单边幅值谱（dBV 或线性 V）。
    </>,
    <>
      <strong>XY 模式（李萨如图形）：</strong>关闭水平时基扫描，将 X 通道与 Y 通道的瞬时电压分别映射到屏幕横纵坐标。当两路同频正弦信号存在相位差 <code>φ</code> 时，合成轨迹为椭圆，其 Y 轴截距半距 <code>y0</code> 与最大纵坐标 <code>ymax</code> 满足 <code>sin φ = y0 / ymax</code>，由协方差符号可区分 <code>0°~90°</code> 与 <code>90°~180°</code>；当频率比为简单整数比 <code>fy : fx = p : q</code> 时，形成稳定的闭合李萨如花纹。
    </>,
  ],
  formulas: [
    {
      tex: 'V_{\\mathrm{rms}} = \\sqrt{\\frac{1}{T}\\int_0^T v^2(t)\\,\\mathrm{d}t},\\quad V_{\\mathrm{rms,sine}} = \\sqrt{V_{\\mathrm{off}}^2 + \\frac{A^2}{2}}',
      desc: '周期信号有效值定义；无偏置正弦波 Vrms = A / √2，叠加直流偏置后满足均方叠加。',
    },
    {
      tex: 'v_{\\mathrm{AM}}(t) = V_{\\mathrm{off}} + A\\left[1 + m\\cos(2\\pi f_a t)\\right]\\sin(2\\pi f_c t + \\varphi_0)',
      desc: '幅度调制（AM）时域表达式，调制深度 m ∈ [0,1]，有效值增大因子为 √(1 + m²/2)。',
    },
    {
      tex: 'v_{\\mathrm{FM}}(t) = V_{\\mathrm{off}} + A\\sin\\!\\left(2\\pi f_c t + \\frac{\\Delta f}{f_m}\\sin(2\\pi f_m t) + \\varphi_0\\right)',
      desc: '频率调制（FM）表达式，瞬时频率 f(t) = fc + Δf·cos(2π fm t)，调制指数 β = Δf / fm。',
    },
    {
      tex: 't_{\\mathrm{trig}} = \\left(k - 1 + \\frac{L - y_{k-1}}{y_k - y_{k-1}}\\right) T_s',
      desc: '数字边沿触发的亚采样线性插值公式，将触发点精确对齐至时间零点，避免波形水平抖动。',
    },
    {
      tex: 't_r \\approx \\frac{\\ln 9}{2\\pi f_c} \\approx \\frac{0.35}{f_c}',
      desc: '一阶 RC 低通系统（带宽限制 fc）的 10%→90% 上升时间与 -3 dB 带宽之间的经典关系。',
    },
    {
      tex: '\\sin\\varphi = \\frac{y_0}{y_{\\max}},\\quad \\varphi = 360^\\circ \\cdot f \\cdot \\Delta t',
      desc: '李萨如椭圆法测相位差公式（y0 为 X=0 处纵截距半距）与时域光标延迟法相位差换算公式。',
    },
  ],
  steps: [
    '观察默认状态：CH1（1 kHz 正弦波）与 CH2（1 kHz、45° 相移正弦波）已在示波器屏幕稳定触发显示，记录自动测量区的 Vpp、Vrms 与频率读数，验证 Vrms ≈ A / √2。',
    '在右侧「信号源 AWG」切换波形为方波，调整占空比至 30% 与 70%，观察波形变化并核对自动测量区的占空比读数；开启「示波器 DSO」中的带宽限制（如 5 kHz），观察方波边沿变缓及上升时间 tr 的增大，验证 tr ≈ 0.35 / fc。',
    '给 CH1 叠加直流偏置（如 +1.5 V），在「示波器 DSO」中依次切换耦合方式为 DC、AC、GND，观察波形垂直位置与 Vavg 的变化。',
    '在「触发 TRIG」中拖动触发电平（或直接拖动屏幕右侧触发箭头），观察触发点移动与失锁现象；切换常规/自动/单次触发模式，体验单次捕获（SINGLE）冻结瞬间波形。',
    '在顶部工具栏开启「十字光标」，直接在示波器屏幕上拖动 X1/X2 与 Y1/Y2 光标，读取 Δt、1/Δt 与 ΔV，并与自动测量值进行比对。',
    '在「示波器 DSO」中开启 MATH 通道，依次尝试 CH1+CH2、CH1−CH2 与 CH1×CH2；同时在下方「FFT 频谱分析」面板切换窗函数与 dBV/线性刻度，观察正弦、方波奇次谐波及 AM/FM 边带频谱。',
    '将顶部视图切换为「XY 李萨如」，调整 CH2 相位（0°、30°、45°、90°、135°）与频率比（1:1、2:1、3:2），验证 sin φ = y0 / ymax 相位差测算，最后点击「保存记录」或「导出 CSV」归档实验数据。',
  ],
  params: [
    { name: '载波频率', symbol: 'f', unit: 'Hz', range: '10 ~ 50k', desc: 'AWG 各通道基础波形频率（对数调节）' },
    { name: '幅值（峰值）', symbol: 'A', unit: 'V', range: '0 ~ 10', desc: '波形峰值幅度，正弦波 Vpp = 2A' },
    { name: '直流偏置', symbol: 'V_{\\mathrm{off}}', unit: 'V', range: '-5 ~ +5', desc: '叠加在信号上的直流电平' },
    { name: '初相位', symbol: '\\varphi_0', unit: '°', range: '-180 ~ 180', desc: '通道相对参考时钟的初始相位角' },
    { name: '占空比', symbol: 'D', unit: '%', range: '5 ~ 95', desc: '方波或脉冲信号高电平占周期的百分比' },
    { name: 'AM 调制深度 / 频率', symbol: 'm,\\,f_a', unit: '— / Hz', range: '0~1 / 10~2k', desc: '调幅深度与包络调制频率' },
    { name: 'FM 频偏 / 频率', symbol: '\\Delta f,\\,f_m', unit: 'Hz', range: '10~5k / 10~1k', desc: '调频最大频偏与调制频率' },
    { name: '叠加噪声', symbol: '\\sigma_n', unit: 'Vrms', range: '0 ~ 2', desc: '加性高斯白噪声有效值' },
    { name: '水平时基', symbol: 'T_{\\mathrm{div}}', unit: 's/div', range: '1 µs ~ 1 s', desc: '1-2-5 步进序列，决定整屏时间跨度 10·Tdiv 与采样率' },
    { name: '垂直灵敏度', symbol: 'V_{\\mathrm{div}}', unit: 'V/div', range: '1 mV ~ 10 V', desc: '1-2-5 步进序列，决定每格电压与 8 位 ADC 满量程（±5 div）' },
    { name: '输入耦合', symbol: '—', unit: '—', range: 'DC / AC / GND', desc: 'AC 为 10 Hz 一阶高通滤波，GND 短接至参考地' },
    { name: '带宽限制', symbol: 'f_c', unit: 'Hz', range: '全带宽 / 20k / 5k / 1k', desc: '前端一阶低通滤波器截止频率' },
    { name: '触发电平 / 滞回', symbol: 'L,\\,H', unit: 'V / div', range: '-10~10 V / 0~0.5 div', desc: '边沿触发阈值与抗噪声滞回带宽度' },
  ],
  questions: [
    '为什么示波器观察叠加有较大直流偏置的微弱交流纹波时，必须先切换为 AC 耦合再调小 V/div？',
    '若被测方波的真实上升时间为 1 µs，而示波器开启了 5 kHz 带宽限制，测得的上升时间大约是多少？为什么？',
    '在自动（Auto）触发和常规（Normal）触发模式下，当触发电平超出信号峰峰值范围时，示波器屏幕表现有何不同？',
    '利用 XY 模式测量同频正弦信号相位差时，仅凭 sin φ = y0 / ymax 为何无法区分 φ 与 180° − φ？如何通过椭圆倾斜方向（或协方差符号）加以判别？',
  ],
};
