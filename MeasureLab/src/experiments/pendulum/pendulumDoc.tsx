/** 倒立摆实验指导文档 */
import type { ExperimentDoc } from '@/components/LabPage';

export const pendulumDoc: ExperimentDoc = {
  objective: [
    '用拉格朗日方程建立小车–倒立摆的完整非线性模型，理解欠驱动机械系统的耦合动力学。',
    '在竖直平衡点线性化得到状态空间模型 (A, B)，分析开环极点与不稳定性。',
    '掌握 LQR 最优控制：选择权重 Q、R，求解连续代数 Riccati 方程得到状态反馈增益 K，观察闭环极点。',
    '比较双环 PID（摆角环 + 位置环）与 LQR 的镇定效果、抗扰能力与位置跟踪能力。',
    '理解能量起摆（Åström–Furuta）控制：从下垂位置注入能量，接近竖直时切换到 LQR 实现全局起摆与稳摆。',
    '用无控制、无阻尼仿真验证机械能守恒，用小角度自由摆验证物理摆周期公式，建立对数值仿真的信任。',
  ],
  principle: [
    <>
      <strong>物理模型。</strong>小车质量 M 在水平导轨上运动，受水平推力 F 与粘性摩擦 −bẋ；摆杆为质量 m、全长 L 的均匀细杆，通过转轴铰接在小车上，转轴有粘性阻尼 −cθ̇。取 θ
      从竖直向上量起（向 +x 倾斜为正），质心到转轴距离 l = L/2，绕质心转动惯量 I = mL²/12 = ml²/3，绕转轴 J = I + ml² = 4ml²/3。
    </>,
    <>
      <strong>拉格朗日推导。</strong>摆杆质心坐标 (x + l sinθ, l cosθ)，系统动能 T = ½(M+m)ẋ² + mlẋθ̇cosθ + ½Jθ̇²，势能 V = mgl cosθ。对 𝓛 = T − V 分别关于广义坐标 x、θ
      应用欧拉–拉格朗日方程并计入非保守广义力（F − bẋ、−cθ̇，以及风力等扰动折算的广义力），得到两个耦合的二阶非线性方程。将其写成 2×2 线性方程组即可解出 ẍ 与 θ̈，再用四阶
      Runge–Kutta 法以 1 ms 固定步长积分；控制器按采样周期 Ts 执行并零阶保持输出。小车撞到 ±1.0 m 限位时施加瞬时冲量，使速度按恢复系数反向，并保持广义动量 p_θ 守恒。
    </>,
    <>
      <strong>线性化与开环特性。</strong>在 θ = 0 附近取 sinθ ≈ θ、cosθ ≈ 1、忽略 θ̇² 项，得到状态 s = [x, ẋ, θ, θ̇]ᵀ 的线性方程 ṡ = As + BF。开环特征值中有一个正实根（约 +√((M+m)mgl/Δ)），说明倒立平衡点不稳定；
      还有一个零极点对应小车位置的可任意平移。只要 (A, B) 可控，就可以用状态反馈 F = −K(s − s_ref) 任意配置闭环极点。
    </>,
    <>
      <strong>LQR 最优控制。</strong>LQR 求使二次型性能指标 J = ∫(sᵀQs + Ru²)dt 最小的控制律，其解为 u = −Ks、K = R⁻¹BᵀP，P 是连续代数 Riccati 方程 AᵀP + PA − PBR⁻¹BᵀP + Q = 0 的唯一对称正定稳定解。本实验先用 Hamilton
      矩阵的<strong>符号函数迭代</strong>得到初解，再用 <strong>Kleinman 牛顿迭代</strong>（每步解一个 Lyapunov 方程）精修到机器精度，并实时显示 K、残差与闭环极点 eig(A − BK)。增大 Q 中的角度权重会使摆角收敛更快，增大 R 会降低控制力、使响应更柔和。
    </>,
    <>
      <strong>双环 PID。</strong>内环以摆角为被控量：F = K_pθ(θ − θ_ref) + K_iθ∫(θ − θ_ref)dt + K_dθθ̇；外环以小车位置为被控量，输出摆角设定值 θ_ref = K_px(x_ref − x) − K_dxẋ（限幅）。
      要让小车右移，摆杆必须先向右倾，这正是倒立摆的<strong>非最小相位</strong>特性——小车会先向反方向“退一步”。PID 结构直观，但各回路参数耦合，整定比 LQR 困难。
    </>,
    <>
      <strong>能量起摆。</strong>定义摆杆的摆动能量 E = ½Jθ̇² + mgl(cosθ − 1)，竖直静止时 E = 0，下垂静止时 E = −2mgl。忽略阻尼时 dE/dt = −mlẍθ̇cosθ，取小车加速度 ẍ = k_E·g·(E/mgl)·sgn(θ̇cosθ)（并限幅）可保证 dE/dt ≥ 0，使能量单调趋于 0，摆杆被“荡”到竖直附近；
      当 |θ| 小于切换角时切换到 LQR 稳摆。期望加速度再通过逆动力学换算为推力 F，并叠加小车回中项防止撞击限位。
    </>,
  ],
  formulas: [
    { tex: 'T=\\tfrac12(M+m)\\dot x^2+ml\\dot x\\dot\\theta\\cos\\theta+\\tfrac12 J\\dot\\theta^2,\\quad V=mgl\\cos\\theta,\\quad J=\\tfrac43 ml^2', desc: '系统动能与势能；l = L/2 为质心到转轴距离，均匀细杆绕质心 I = ml²/3。' },
    { tex: '(M+m)\\ddot x+ml\\cos\\theta\\,\\ddot\\theta-ml\\sin\\theta\\,\\dot\\theta^2=F-b\\dot x', desc: '关于小车坐标 x 的拉格朗日方程。' },
    { tex: 'ml\\cos\\theta\\,\\ddot x+J\\ddot\\theta-mgl\\sin\\theta=-c\\dot\\theta', desc: '关于摆角 θ 的拉格朗日方程（θ 自竖直向上量起）。' },
    {
      tex: 'A=\\begin{bmatrix}0&1&0&0\\\\0&-\\frac{Jb}{\\Delta}&-\\frac{m^2l^2g}{\\Delta}&\\frac{mlc}{\\Delta}\\\\0&0&0&1\\\\0&\\frac{mlb}{\\Delta}&\\frac{(M+m)mgl}{\\Delta}&-\\frac{(M+m)c}{\\Delta}\\end{bmatrix},\\ B=\\begin{bmatrix}0\\\\\\frac{J}{\\Delta}\\\\0\\\\-\\frac{ml}{\\Delta}\\end{bmatrix}',
      desc: '竖直平衡点线性化状态方程 ṡ = As + BF，Δ = (M+m)J − m²l²。',
    },
    { tex: 'A^{\\mathsf T}P+PA-PBR^{-1}B^{\\mathsf T}P+Q=0,\\qquad K=R^{-1}B^{\\mathsf T}P,\\quad u=-K(s-s_{\\mathrm{ref}})', desc: '连续代数 Riccati 方程与 LQR 最优增益。' },
    { tex: '(A-BK_k)^{\\mathsf T}P_{k+1}+P_{k+1}(A-BK_k)+Q+K_k^{\\mathsf T}RK_k=0', desc: 'Kleinman 迭代：每步求解一个 Lyapunov 方程，二次收敛到稳定解。' },
    { tex: 'E=\\tfrac12J\\dot\\theta^2+mgl(\\cos\\theta-1),\\qquad \\ddot x_d=\\operatorname{sat}\\!\\big(k_E\\,g\\,\\tfrac{E}{mgl}\\,\\operatorname{sgn}(\\dot\\theta\\cos\\theta)\\big)', desc: '能量起摆控制律，保证 dE/dt = −ml ẍ θ̇ cosθ ≥ 0。' },
    { tex: 'T_0=2\\pi\\sqrt{\\dfrac{J}{mgl}}=2\\pi\\sqrt{\\dfrac{2L}{3g}}', desc: '小车锁定时下垂小幅摆动周期（物理摆公式），用于验证仿真精度。' },
    { tex: '\\det(sI-A)=s^n+c_{n-1}s^{n-1}+\\cdots+c_0,\\quad c_{n-k}=-\\tfrac1k\\operatorname{tr}(AM_k)', desc: 'Faddeev–LeVerrier 算法求特征多项式，进而求开环/闭环极点。' },
  ],
  steps: [
    '选择“无控制”，将小车摩擦 b 与摆轴阻尼 c 调为 0，初始角设为 30°，点击开始：观察摆杆大幅摆动、小车往复运动，能量曲线中 E 保持水平，读数“能量漂移”应在 10⁻⁷ 量级。',
    '打开“锁定小车”，初始角设为 175°（接近下垂），复位并运行，从 θ 曲线读出周期，与公式 2π√(2L/3g) 比较；再恢复 b、c，观察阻尼衰减。',
    '关闭锁定，切换到 LQR，初始角 10°：观察摆角与小车位置收敛到 0，记录增益 K、开环极点与闭环极点；调节 Q 中 θ 权重与 R，比较收敛速度与最大控制力。',
    '拖动“小车目标位置”滑块，观察小车先反向小退再移动到目标（非最小相位），同时保持摆杆竖直。',
    '点击“推一下”或按键盘 ←/→ 施加扰动，增加持续风力，观察稳态摆角偏置与小车位置偏差；减小力饱和限制，观察何时失稳。',
    '切换到双环 PID，比较其与 LQR 在相同扰动下的响应；尝试增大位置环增益直至闭环极点越过虚轴，观察振荡发散。',
    '切换到“能量起摆”（自动设为下垂 180°），点击开始：观察能量曲线逐步升至竖直能量、相平面轨迹螺旋外扩，摆杆接近竖直时切换为 LQR 稳定。',
    '保存实验记录或导出 CSV（含 t、θ、θ̇、x、ẋ、F 以及参数与 K 增益），撰写实验报告。',
  ],
  params: [
    { name: '小车质量', symbol: 'M', unit: 'kg', range: '0.2 ~ 5', desc: '小车与传动等效质量' },
    { name: '摆杆质量', symbol: 'm', unit: 'kg', range: '0.05 ~ 2', desc: '均匀细杆质量' },
    { name: '摆杆全长', symbol: 'L', unit: 'm', range: '0.2 ~ 1.2', desc: '质心距转轴 l = L/2' },
    { name: '重力加速度', symbol: 'g', unit: 'm/s²', range: '1 ~ 25', desc: '可模拟月球 1.62、火星 3.71 等' },
    { name: '小车摩擦系数', symbol: 'b', unit: 'N·s/m', range: '0 ~ 3', desc: '粘性摩擦力 −bẋ' },
    { name: '摆轴阻尼系数', symbol: 'c', unit: 'N·m·s/rad', range: '0 ~ 0.05', desc: '粘性阻尼力矩 −cθ̇' },
    { name: '恢复系数', symbol: 'e', unit: '—', range: '0 ~ 1', desc: '撞击 ±1.0 m 限位后速度反向比例' },
    { name: '初始摆角', symbol: '\\theta_0', unit: '°', range: '−180 ~ 180', desc: '0° 为竖直向上，180° 为下垂' },
    { name: '小车目标位置', symbol: 'x_{ref}', unit: 'm', range: '−0.8 ~ 0.8', desc: 'LQR / PID / 起摆回中的位置设定值' },
    { name: '力饱和', symbol: 'F_{max}', unit: 'N', range: '2 ~ 60', desc: '控制器输出限幅' },
    { name: '控制周期', symbol: 'T_s', unit: 'ms', range: '1 ~ 50', desc: '控制器采样周期（零阶保持），积分步长固定 1 ms' },
    { name: 'LQR 权重', symbol: 'Q=\\mathrm{diag}(q_x,q_{\\dot x},q_\\theta,q_{\\dot\\theta}),\\ R', unit: '—', range: '10⁻² ~ 10³', desc: '状态偏差与控制能量的相对代价' },
    { name: '摆角环 PID', symbol: 'K_{p\\theta},K_{i\\theta},K_{d\\theta}', unit: 'N/rad 等', range: '见滑块', desc: '内环：输出推力' },
    { name: '位置环 PD', symbol: 'K_{px},K_{dx}', unit: 'rad/m, rad·s/m', range: '0 ~ 0.5', desc: '外环：输出摆角设定值（限幅 ±θ_ref,max）' },
    { name: '能量增益', symbol: 'k_E', unit: '—', range: '0.1 ~ 3', desc: '能量起摆注入速率' },
    { name: '起摆加速度上限', symbol: 'a_{max}', unit: 'm/s²', range: '1 ~ 10', desc: '起摆阶段小车加速度限幅' },
    { name: '切换角', symbol: '\\theta_{sw}', unit: '°', range: '5 ~ 45', desc: '|θ| 小于该角时切换到 LQR' },
    { name: '风力', symbol: 'F_w', unit: 'N', range: '−5 ~ 5', desc: '作用于摆杆质心的持续水平力' },
    { name: '冲击力', symbol: 'F_p', unit: 'N', range: '0 ~ 30', desc: '“推一下”：作用于摆杆顶端 0.1 s' },
    { name: '键盘推力', symbol: 'F_k', unit: 'N', range: '0 ~ 20', desc: '按住 ←/→ 时直接作用于小车（不受饱和限制）' },
  ],
  questions: [
    '为什么倒立摆开环有一个正实极点？它的大小与摆长 L 有何关系？摆越长越容易还是越难控制？',
    'LQR 的位置增益 K₁ 与角度增益 K₃ 同号，这在物理上意味着什么？与非最小相位特性有何联系？',
    '控制周期 Ts 增大到多少时 LQR 开始失效？试从离散化与采样定理角度解释。',
    '持续风力作用下，为什么平衡时摆杆必然倾斜 θ = −arctan(F_w/mg)？LQR 与双环 PID 的小车位置为何都会出现稳态偏差，怎样消除（提示：位置积分）？',
    '能量起摆中为什么用 sgn(θ̇cosθ) 决定加速度方向？若力饱和过小会出现什么现象？',
    '无阻尼仿真中能量漂移与积分步长 h 的关系如何？RK4 的局部截断误差阶数是多少？',
  ],
};
