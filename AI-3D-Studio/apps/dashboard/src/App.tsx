import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BookOpen,
  Box,
  CheckCircle2,
  Clapperboard,
  Copy,
  Cpu,
  ExternalLink,
  Film,
  FolderOpen,
  HardDrive,
  Image as ImageIcon,
  Layers,
  Play,
  PlusCircle,
  RefreshCw,
  Settings,
  Square,
  Terminal,
  Trash2,
} from 'lucide-react';

type TabKey = 'overview' | 'projects' | 'render' | 'media' | 'storage' | 'settings';

const AI_PROMPTS = [
  {
    title: '新建科幻三维场景与 1080P 视频',
    prompt:
      '请在 AI-3D-Studio 中基于 full-pipeline 模板创建新项目「DeepSpace-Probe」，用 Blender bpy 建模深空探测器并导出 GLB，再用 Three.js + Remotion 制作 10 秒 1080P 30FPS 视频，全部动画遵循 time = frame / fps 并输出至少 4 张预览图审查。',
  },
  {
    title: 'Blender 后台程序化建模与多格式导出',
    prompt:
      '请使用 AI-3D-Studio/blender/scripts/common_utils.py 与 pbr_library.py 编写参数化建模脚本，利用 RTX 4060 OptiX 渲染 1920×1080 Cycles 展示图，并自动导出 GLB 与 OBJ 到 exports/ 目录。',
  },
  {
    title: '将现有三维场景导出为竖屏短视频 (9:16)',
    prompt:
      '请使用 scripts/render-video.mjs 与 vertical-9x16 预设渲染 PlanetLaboratory-Vertical，完成后用 ffprobe 校验编码和分辨率，并截取 3 个时间点的 PNG 做视觉检查。',
  },
];

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || `请求失败 (${res.status})`);
  return data as T;
}

export function App() {
  const [tab, setTab] = useState<TabKey>('overview');
  const [envData, setEnvData] = useState<any>(null);
  const [config, setConfig] = useState<any>(null);
  const [presets, setPresets] = useState<any>(null);
  const [templates, setTemplates] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [services, setServices] = useState<any[]>([]);
  const [tasks, setTasks] = useState<any[]>([]);
  const [media, setMedia] = useState<any>({ videos: [], renders: [], previews: [], exports: [] });
  const [disk, setDisk] = useState<any>(null);
  const [logsList, setLogsList] = useState<any[]>([]);
  const [selectedLog, setSelectedLog] = useState<{ file: string; content: string } | null>(null);
  const [docsList, setDocsList] = useState<any[]>([]);
  const [selectedDoc, setSelectedDoc] = useState<{ file: string; content: string } | null>(null);
  const [lightboxImg, setLightboxImg] = useState<{ url: string; name: string } | null>(null);
  const [toast, setToast] = useState<string>('');
  const [busy, setBusy] = useState<string>('');

  // 新建项目表单
  const [newProjName, setNewProjName] = useState('');
  const [newProjDisplay, setNewProjDisplay] = useState('');
  const [newProjTpl, setNewProjTpl] = useState('three-basic');

  // 渲染表单
  const [renderComp, setRenderComp] = useState('PlanetLaboratory-1080p');
  const [renderPreset, setRenderPreset] = useState('standard-1080p');
  const [renderFrames, setRenderFrames] = useState('');
  const [blenderProject, setBlenderProject] = useState('Planet-Laboratory');
  const [blenderEngine, setBlenderEngine] = useState('CYCLES');
  const [blenderSamples, setBlenderSamples] = useState(32);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const refreshAll = useCallback(async () => {
    try {
      const [env, cfg, pr, tpls, projs, svcs, tks, med, dsk, lgs, dcs] = await Promise.all([
        apiJson<any>('/api/environment'),
        apiJson<any>('/api/config'),
        apiJson<any>('/api/presets'),
        apiJson<any>('/api/templates'),
        apiJson<any>('/api/projects'),
        apiJson<any>('/api/services'),
        apiJson<any>('/api/tasks'),
        apiJson<any>('/api/media'),
        apiJson<any>('/api/disk'),
        apiJson<any>('/api/logs'),
        apiJson<any>('/api/docs'),
      ]);
      setEnvData(env);
      setConfig(cfg);
      setPresets(pr);
      setTemplates(tpls.templates || []);
      setProjects(projs.projects || []);
      setServices(svcs.services || []);
      setTasks(tks.tasks || []);
      setMedia(med);
      setDisk(dsk);
      setLogsList(lgs.logs || []);
      setDocsList(dcs.docs || []);
    } catch (err: any) {
      notify(`加载数据失败: ${err.message}`);
    }
  }, []);

  useEffect(() => {
    refreshAll();
    const timer = setInterval(async () => {
      try {
        const [tks, svcs] = await Promise.all([
          apiJson<any>('/api/tasks'),
          apiJson<any>('/api/services'),
        ]);
        setTasks(tks.tasks || []);
        setServices(svcs.services || []);
      } catch {
        // ignore transient poll
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [refreshAll]);

  const runAction = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    try {
      await fn();
    } catch (err: any) {
      notify(`操作失败: ${err.message}`);
    } finally {
      setBusy('');
    }
  };

  const navItems: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'overview', label: '总览与硬件', icon: <Activity size={16} /> },
    { key: 'projects', label: '项目与七套模板', icon: <Layers size={16} /> },
    { key: 'render', label: '视频与 Blender 渲染', icon: <Clapperboard size={16} /> },
    { key: 'media', label: '成果媒体库', icon: <Film size={16} /> },
    { key: 'storage', label: '磁盘缓存与日志', icon: <HardDrive size={16} /> },
    { key: 'settings', label: '配置 · 文档 · 指令', icon: <Settings size={16} /> },
  ];

  const presetList = presets ? Object.values(presets.presets || {}) : [];

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#070c18' }}>
      {/* 左侧导航栏 */}
      <aside
        style={{
          width: 248,
          background: '#0b1222',
          borderRight: '1px solid rgba(110, 178, 255, 0.16)',
          padding: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
          position: 'sticky',
          top: 0,
          height: '100vh',
        }}
      >
        <div>
          <div style={{ fontSize: 11, letterSpacing: '0.2em', color: '#38bdf8' }}>
            LOCALHOST · 127.0.0.1
          </div>
          <h1 style={{ fontSize: 20, fontWeight: 700, marginTop: 4 }}>AI-3D-Studio</h1>
          <div style={{ fontSize: 12, color: '#8ba7cb', marginTop: 2 }}>中文三维创作控制面板</div>
        </div>

        <nav style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          {navItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                padding: '10px 12px',
                borderRadius: 10,
                border: tab === item.key ? '1px solid rgba(56,189,248,0.55)' : '1px solid transparent',
                background: tab === item.key ? 'rgba(14,116,184,0.28)' : 'transparent',
                color: tab === item.key ? '#f0f9ff' : '#9bb5d6',
                fontSize: 13,
                fontWeight: tab === item.key ? 600 : 500,
                cursor: 'pointer',
                textAlign: 'left',
              }}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div style={{ marginTop: 'auto', ...panelCardStyle, padding: 12 }}>
          <div style={{ fontSize: 11, color: '#7cc4ff', fontWeight: 600 }}>安全边界状态</div>
          <div style={{ fontSize: 11, color: '#9ab4d4', marginTop: 4, lineHeight: 1.55 }}>
            • 仅监听本机 127.0.0.1<br />
            • 目录访问严格白名单校验<br />
            • 缓存清理绝不触碰作品文件
          </div>
          <button
            type="button"
            onClick={() => runAction('refresh', refreshAll)}
            style={{ ...primaryBtnStyle, width: '100%', marginTop: 10 }}
          >
            <RefreshCw size={13} /> 刷新全部状态
          </button>
        </div>
      </aside>

      {/* 主工作区 */}
      <main style={{ flex: 1, padding: 24, overflowY: 'auto' }}>
        {toast ? (
          <div
            style={{
              position: 'fixed',
              top: 18,
              right: 24,
              zIndex: 100,
              background: 'rgba(14, 116, 144, 0.96)',
              border: '1px solid rgba(125, 211, 252, 0.5)',
              color: '#fff',
              padding: '10px 18px',
              borderRadius: 10,
              fontSize: 13,
              boxShadow: '0 10px 30px rgba(0,0,0,0.45)',
            }}
          >
            {toast}
          </div>
        ) : null}

        {/* ==================== 1. 总览与硬件 ==================== */}
        {tab === 'overview' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h2 style={{ fontSize: 22, fontWeight: 700 }}>工作室环境总览</h2>
                <div style={{ fontSize: 13, color: '#8eaad0', marginTop: 4 }}>
                  根目录：{envData?.workspace?.root || '加载中...'}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  disabled={busy === 'doctor'}
                  onClick={() =>
                    runAction('doctor', async () => {
                      const r = await apiJson<any>('/api/environment/doctor', { method: 'POST' });
                      setEnvData(r.report);
                      notify('环境检测完成，已更新 environment.json 与报告');
                    })
                  }
                  style={primaryBtnStyle}
                >
                  <RefreshCw size={14} /> {busy === 'doctor' ? '检测中...' : '重新检测环境 (Doctor)'}
                </button>
                <button
                  type="button"
                  disabled={busy === 'probe'}
                  onClick={() =>
                    runAction('probe', async () => {
                      await apiJson('/api/blender/probe', { method: 'POST' });
                      await refreshAll();
                      notify('Blender GPU 渲染后端检测完成');
                    })
                  }
                  style={secondaryBtnStyle}
                >
                  <Cpu size={14} /> {busy === 'probe' ? '探测中...' : '重新探测 Blender GPU'}
                </button>
              </div>
            </header>

            {/* 硬件核心指标卡片 */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <StatCard
                title="处理器 (CPU)"
                value={envData?.hardware?.cpu?.model?.split(' w/')[0] || '-'}
                sub={`${envData?.hardware?.cpu?.physicalCores || '-'} 核 / ${envData?.hardware?.cpu?.logicalCores || '-'} 线程`}
              />
              <StatCard
                title="独立显卡 (GPU)"
                value={envData?.hardware?.gpus?.discrete?.[0]?.name || '未检测到'}
                sub={`显存 ${envData?.hardware?.gpus?.discrete?.[0]?.vram || '-'} · 驱动 ${envData?.hardware?.gpus?.discrete?.[0]?.driverVersion || '-'}`}
              />
              <StatCard
                title="Blender 后端"
                value={envData?.software?.blender?.installed ? `Blender ${envData.software.blender.version}` : '未就绪'}
                sub={
                  envData?.software?.blender?.devices?.backends?.OPTIX?.available
                    ? 'OPTIX + CUDA 硬件加速已启用'
                    : 'CPU / 兼容模式'
                }
              />
              <StatCard
                title="系统内存 / 磁盘"
                value={`${envData?.hardware?.memory?.totalGB || '-'} GB RAM`}
                sub={`C 盘剩余 ${envData?.hardware?.disks?.[0]?.FreeGB || '-'} GB · 工作室占用 ${disk?.totalFormatted || '-'}`}
              />
            </div>

            {/* 本地服务一键启停 */}
            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>本地三维预览与工作台服务 (127.0.0.1)</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                {services.map((svc) => (
                  <div
                    key={svc.id}
                    style={{
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(110,178,255,0.16)',
                      borderRadius: 10,
                      padding: 14,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 14 }}>{svc.name}</strong>
                      <span
                        style={{
                          fontSize: 11,
                          padding: '2px 8px',
                          borderRadius: 999,
                          background: svc.status === 'running' ? 'rgba(34,197,94,0.2)' : 'rgba(148,163,184,0.15)',
                          color: svc.status === 'running' ? '#4ade80' : '#94a3b8',
                        }}
                      >
                        {svc.status === 'running' ? '运行中' : '未启动'}
                      </span>
                    </div>
                    <div style={{ fontSize: 12, color: '#7ea1ca', margin: '6px 0 12px' }}>{svc.url}</div>
                    <div style={{ display: 'flex', gap: 8 }}>
                      {svc.status === 'running' ? (
                        <>
                          <a
                            href={svc.url}
                            target="_blank"
                            rel="noreferrer"
                            style={{ ...primaryBtnStyle, textDecoration: 'none' }}
                          >
                            <ExternalLink size={13} /> 打开页面
                          </a>
                          <button
                            type="button"
                            onClick={() =>
                              runAction(`stop-${svc.id}`, async () => {
                                const r = await apiJson<any>('/api/services/stop', {
                                  method: 'POST',
                                  body: JSON.stringify({ id: svc.id }),
                                });
                                setServices(r.services);
                                notify(`已停止服务：${svc.name}`);
                              })
                            }
                            style={dangerBtnStyle}
                          >
                            <Square size={13} /> 停止
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            runAction(`start-${svc.id}`, async () => {
                              const r = await apiJson<any>('/api/services/start', {
                                method: 'POST',
                                body: JSON.stringify({ id: svc.id }),
                              });
                              setServices(r.services);
                              notify(`已启动服务：${svc.name} (${svc.url})`);
                            })
                          }
                          style={primaryBtnStyle}
                        >
                          <Play size={13} /> 启动服务
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 快捷白名单目录 */}
            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>快捷打开输出与工作目录（严格白名单）</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {[
                  ['videos', '视频输出 (videos)'],
                  ['renders', 'Blender 渲染图 (renders)'],
                  ['previews', '预览图 (previews)'],
                  ['exports', '模型导出 (exports)'],
                  ['projects', '作品项目 (projects)'],
                  ['assets', '共享资产 (assets)'],
                  ['docs', '中文文档 (docs)'],
                  ['logs', '运行日志 (logs)'],
                ].map(([folder, label]) => (
                  <button
                    key={folder}
                    type="button"
                    onClick={() =>
                      runAction(`open-${folder}`, async () => {
                        await apiJson('/api/open-folder', {
                          method: 'POST',
                          body: JSON.stringify({ folder }),
                        });
                        notify(`已在资源管理器打开目录：${folder}`);
                      })
                    }
                    style={secondaryBtnStyle}
                  >
                    <FolderOpen size={14} /> {label}
                  </button>
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {/* ==================== 2. 项目与七套模板 ==================== */}
        {tab === 'projects' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <h2 style={{ fontSize: 22, fontWeight: 700 }}>项目管理与七套复用模板</h2>

            {/* 新建项目表单 */}
            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>
                <PlusCircle size={16} /> 快速创建新项目（直接复用根依赖，无需重复 npm install）
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                <label style={fieldLabelStyle}>
                  <span>项目目录名（英文或中文）</span>
                  <input
                    value={newProjName}
                    onChange={(e) => setNewProjName(e.target.value)}
                    placeholder="例如：Solar-Explorer"
                    style={inputStyle}
                  />
                </label>
                <label style={fieldLabelStyle}>
                  <span>中文展示名称</span>
                  <input
                    value={newProjDisplay}
                    onChange={(e) => setNewProjDisplay(e.target.value)}
                    placeholder="例如：太阳系探索者"
                    style={inputStyle}
                  />
                </label>
                <label style={fieldLabelStyle}>
                  <span>选择模板 (7 套可选)</span>
                  <select value={newProjTpl} onChange={(e) => setNewProjTpl(e.target.value)} style={inputStyle}>
                    {templates.map((t) => (
                      <option key={t.id} value={t.id} style={{ color: '#0f172a' }}>
                        [{t.code}] {t.name}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <button
                type="button"
                disabled={!newProjName.trim() || busy === 'create-proj'}
                onClick={() =>
                  runAction('create-proj', async () => {
                    const r = await apiJson<any>('/api/projects/create', {
                      method: 'POST',
                      body: JSON.stringify({
                        name: newProjName.trim(),
                        displayName: newProjDisplay.trim() || newProjName.trim(),
                        template: newProjTpl,
                      }),
                    });
                    setNewProjName('');
                    setNewProjDisplay('');
                    await refreshAll();
                    notify(`项目创建成功：${r.project.displayName} (${r.project.template})`);
                  })
                }
                style={{ ...primaryBtnStyle, marginTop: 12 }}
              >
                <PlusCircle size={14} /> 立即创建项目
              </button>
            </section>

            {/* 现有项目列表 */}
            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>工作室已有项目 ({projects.length})</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
                {projects.map((p) => (
                  <div
                    key={p.name}
                    style={{
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(110,178,255,0.18)',
                      borderRadius: 10,
                      padding: 14,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ fontSize: 15 }}>{p.displayName || p.name}</strong>
                      <span style={{ fontSize: 11, color: '#38bdf8' }}>{p.template}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#9ab4d4', marginTop: 6, lineHeight: 1.5 }}>
                      {p.description || p.path}
                    </div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
                      {p.hasBlender ? <span style={tagStyle}>Blender</span> : null}
                      {p.hasWebApp ? <span style={tagStyle}>Three.js 网页</span> : null}
                      {p.hasRemotion ? <span style={tagStyle}>Remotion 视频</span> : null}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* 七套模板一览 */}
            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>七套标准可复用模板图鉴</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: 10 }}>
                {templates.map((t) => (
                  <div
                    key={t.id}
                    onClick={() => setNewProjTpl(t.id)}
                    style={{
                      cursor: 'pointer',
                      background: newProjTpl === t.id ? 'rgba(14,116,184,0.22)' : 'rgba(255,255,255,0.03)',
                      border: newProjTpl === t.id ? '1px solid #38bdf8' : '1px solid rgba(110,178,255,0.14)',
                      borderRadius: 10,
                      padding: 12,
                    }}
                  >
                    <div style={{ fontSize: 11, color: '#60a5fa' }}>模板 {t.code} · {t.id}</div>
                    <div style={{ fontSize: 14, fontWeight: 600, marginTop: 4 }}>{t.name}</div>
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {/* ==================== 3. 视频与 Blender 渲染 ==================== */}
        {tab === 'render' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <h2 style={{ fontSize: 22, fontWeight: 700 }}>Remotion 视频与 Blender 后台渲染中心</h2>

            {/* 8 套视频规格预设 */}
            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>8 套视频规格预设（默认推荐标准 1080P 30FPS）</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 8, marginBottom: 14 }}>
                {presetList.map((pr: any) => (
                  <button
                    key={pr.id}
                    type="button"
                    onClick={() => setRenderPreset(pr.id)}
                    style={{
                      textAlign: 'left',
                      padding: 10,
                      borderRadius: 9,
                      border: renderPreset === pr.id ? '1px solid #38bdf8' : '1px solid rgba(110,178,255,0.16)',
                      background: renderPreset === pr.id ? 'rgba(14,116,184,0.28)' : 'rgba(255,255,255,0.03)',
                      color: '#eaf2ff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{pr.label}</div>
                    <div style={{ fontSize: 11, color: '#8fb4dd', marginTop: 3 }}>
                      {pr.width}×{pr.height} · {pr.fps}FPS · CRF {pr.crf}
                    </div>
                  </button>
                ))}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
                <label style={fieldLabelStyle}>
                  <span>视频合成 (Composition)</span>
                  <select value={renderComp} onChange={(e) => setRenderComp(e.target.value)} style={inputStyle}>
                    <option value="PlanetLaboratory-1080p" style={{ color: '#0f172a' }}>PlanetLaboratory-1080p (星球实验室)</option>
                    <option value="PlanetLaboratory-Preview" style={{ color: '#0f172a' }}>PlanetLaboratory-Preview (快速预览)</option>
                    <option value="PlanetLaboratory-Vertical" style={{ color: '#0f172a' }}>PlanetLaboratory-Vertical (竖屏 9:16)</option>
                    <option value="PlanetLaboratory-Square" style={{ color: '#0f172a' }}>PlanetLaboratory-Square (方形 1:1)</option>
                    <option value="RemotionBasicDemo" style={{ color: '#0f172a' }}>RemotionBasicDemo (动画演示)</option>
                    <option value="ThreeRemotionDemo" style={{ color: '#0f172a' }}>ThreeRemotionDemo (3D联合演示)</option>
                  </select>
                </label>
                <label style={fieldLabelStyle}>
                  <span>可选帧范围（留空渲染完整时长）</span>
                  <input
                    value={renderFrames}
                    onChange={(e) => setRenderFrames(e.target.value)}
                    placeholder="例如：0-59"
                    style={inputStyle}
                  />
                </label>
              </div>
              <button
                type="button"
                onClick={() =>
                  runAction('render-video', async () => {
                    await apiJson('/api/tasks/render-video', {
                      method: 'POST',
                      body: JSON.stringify({
                        composition: renderComp,
                        preset: renderPreset,
                        frames: renderFrames.trim() || undefined,
                      }),
                    });
                    await refreshAll();
                    notify(`已提交 Remotion 渲染任务：${renderComp} (${renderPreset})`);
                  })
                }
                style={{ ...primaryBtnStyle, marginTop: 12 }}
              >
                <Clapperboard size={14} /> 开始渲染 MP4 视频
              </button>
            </section>

            {/* Blender 后台任务 */}
            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>Blender 自动化建模与 Cycles/EEVEE 渲染</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                <label style={fieldLabelStyle}>
                  <span>目标项目</span>
                  <select value={blenderProject} onChange={(e) => setBlenderProject(e.target.value)} style={inputStyle}>
                    {projects.map((p) => (
                      <option key={p.name} value={p.name} style={{ color: '#0f172a' }}>{p.displayName || p.name}</option>
                    ))}
                  </select>
                </label>
                <label style={fieldLabelStyle}>
                  <span>渲染引擎</span>
                  <select value={blenderEngine} onChange={(e) => setBlenderEngine(e.target.value)} style={inputStyle}>
                    <option value="CYCLES" style={{ color: '#0f172a' }}>Cycles (OptiX GPU 光追)</option>
                    <option value="EEVEE" style={{ color: '#0f172a' }}>EEVEE Next (实时光栅)</option>
                  </select>
                </label>
                <label style={fieldLabelStyle}>
                  <span>采样数 (Samples)</span>
                  <input
                    type="number"
                    min={8}
                    max={256}
                    value={blenderSamples}
                    onChange={(e) => setBlenderSamples(Number(e.target.value) || 32)}
                    style={inputStyle}
                  />
                </label>
              </div>
              <div style={{ display: 'flex', gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() =>
                    runAction('bl-model', async () => {
                      await apiJson('/api/tasks/blender-model', {
                        method: 'POST',
                        body: JSON.stringify({ project: blenderProject, samples: blenderSamples }),
                      });
                      await refreshAll();
                      notify('已提交 Blender 程序化建模与导出 GLB 任务');
                    })
                  }
                  style={primaryBtnStyle}
                >
                  <Box size={14} /> 运行 Blender 建模与 GLB 导出
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction('bl-render', async () => {
                      await apiJson('/api/tasks/blender-render', {
                        method: 'POST',
                        body: JSON.stringify({
                          project: blenderProject,
                          engine: blenderEngine,
                          samples: blenderSamples,
                        }),
                      });
                      await refreshAll();
                      notify('已提交 Blender 后台渲染任务');
                    })
                  }
                  style={secondaryBtnStyle}
                >
                  <ImageIcon size={14} /> 渲染 .blend 静态大图
                </button>
              </div>
            </section>

            {/* 实时任务队列 */}
            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>
                <Terminal size={15} /> 后台任务队列与实时输出 ({tasks.length})
              </h3>
              {tasks.length === 0 ? (
                <div style={{ fontSize: 13, color: '#7f9bc0' }}>暂无运行中或历史后台任务。</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {tasks.map((t) => (
                    <div
                      key={t.id}
                      style={{
                        background: 'rgba(255,255,255,0.03)',
                        border: '1px solid rgba(110,178,255,0.16)',
                        borderRadius: 10,
                        padding: 12,
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>{t.title}</strong>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 12, color: t.status === 'completed' ? '#4ade80' : t.status === 'failed' ? '#f87171' : '#38bdf8' }}>
                            {t.status}
                          </span>
                          {t.status === 'running' ? (
                            <button
                              type="button"
                              onClick={() => apiJson('/api/tasks/cancel', { method: 'POST', body: JSON.stringify({ id: t.id }) })}
                              style={dangerBtnStyle}
                            >
                              中止
                            </button>
                          ) : null}
                        </div>
                      </div>
                      <pre
                        style={{
                          marginTop: 8,
                          background: '#050811',
                          padding: 10,
                          borderRadius: 8,
                          fontSize: 11,
                          color: '#a8c6e8',
                          maxHeight: 160,
                          overflow: 'auto',
                        }}
                      >
                        {(t.logs || []).slice(-20).join('\n') || '等待输出...'}
                      </pre>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        ) : null}

        {/* ==================== 4. 成果媒体库 ==================== */}
        {tab === 'media' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <h2 style={{ fontSize: 22, fontWeight: 700 }}>成果媒体库（成品视频 · 渲染图 · GLB 资产）</h2>

            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>已渲染成品视频 ({media.videos?.length || 0})</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 14 }}>
                {(media.videos || []).map((v: any) => (
                  <div
                    key={v.relPath}
                    style={{
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(110,178,255,0.18)',
                      borderRadius: 12,
                      padding: 12,
                    }}
                  >
                    <video
                      src={v.url}
                      controls
                      style={{ width: '100%', borderRadius: 8, background: '#000', maxHeight: 240 }}
                    />
                    <div style={{ marginTop: 8, fontSize: 13, fontWeight: 600 }}>{v.name}</div>
                    <div style={{ fontSize: 11, color: '#8ba8cc', marginTop: 2 }}>
                      {v.relPath} · {v.formattedSize}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>
                预览图与 Blender 高清渲染图 ({(media.previews?.length || 0) + (media.renders?.length || 0)})
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
                {[...(media.previews || []), ...(media.renders || [])].map((img: any) => (
                  <div
                    key={img.relPath}
                    onClick={() => setLightboxImg({ url: img.url, name: img.relPath })}
                    style={{
                      cursor: 'pointer',
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(110,178,255,0.16)',
                      borderRadius: 10,
                      overflow: 'hidden',
                    }}
                  >
                    <img
                      src={img.url}
                      alt={img.name}
                      style={{ width: '100%', height: 130, objectFit: 'cover', display: 'block' }}
                    />
                    <div style={{ padding: 8 }}>
                      <div style={{ fontSize: 12, fontWeight: 600, wordBreak: 'break-all' }}>{img.name}</div>
                      <div style={{ fontSize: 11, color: '#83a1c5' }}>{img.formattedSize}</div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>已导出三维模型资产 ({media.exports?.length || 0})</h3>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {(media.exports || []).map((m: any) => (
                  <div key={m.relPath} style={{ ...tagStyle, padding: '8px 12px', fontSize: 12 }}>
                    {m.relPath} ({m.formattedSize})
                  </div>
                ))}
              </div>
            </section>
          </div>
        ) : null}

        {/* ==================== 5. 磁盘与日志 ==================== */}
        {tab === 'storage' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <h2 style={{ fontSize: 22, fontWeight: 700 }}>磁盘空间统计 · 安全缓存清理 · 日志中心</h2>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() =>
                    runAction('clean-dry', async () => {
                      const r = await apiJson<any>('/api/cache/clean', {
                        method: 'POST',
                        body: JSON.stringify({ dryRun: true }),
                      });
                      notify(`演练评估：当前可安全释放缓存 ${r.freedFormatted}`);
                    })
                  }
                  style={secondaryBtnStyle}
                >
                  评估可清理缓存
                </button>
                <button
                  type="button"
                  onClick={() =>
                    runAction('clean-real', async () => {
                      const r = await apiJson<any>('/api/cache/clean', {
                        method: 'POST',
                        body: JSON.stringify({ dryRun: false }),
                      });
                      await refreshAll();
                      notify(`已安全释放缓存 ${r.freedFormatted}（作品与工具均受保护）`);
                    })
                  }
                  style={primaryBtnStyle}
                >
                  <Trash2 size={14} /> 一键安全清理缓存
                </button>
              </div>
            </header>

            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>工作室总占用：{disk?.totalFormatted || '-'}</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {(disk?.items || []).map((item: any) => {
                  const pct = disk.totalBytes > 0 ? Math.max(1, (item.bytes / disk.totalBytes) * 100) : 0;
                  return (
                    <div key={item.key}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}>
                        <span>{item.label}</span>
                        <span style={{ color: '#9ec4f5' }}>
                          {item.formatted} ({item.files} 文件)
                        </span>
                      </div>
                      <div style={{ height: 8, background: 'rgba(255,255,255,0.08)', borderRadius: 999, overflow: 'hidden' }}>
                        <div
                          style={{
                            width: `${pct}%`,
                            height: '100%',
                            background: item.cleanable ? '#fbbf24' : 'linear-gradient(90deg,#38bdf8,#6366f1)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>运行日志浏览 ({logsList.length})</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '280px 1fr', gap: 14 }}>
                <div style={{ maxHeight: 360, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {logsList.map((lg) => (
                    <button
                      key={lg.relPath}
                      type="button"
                      onClick={async () => {
                        const r = await apiJson<any>(`/api/logs/read?file=${encodeURIComponent(lg.relPath)}`);
                        setSelectedLog(r);
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: selectedLog?.file === lg.relPath ? '1px solid #38bdf8' : '1px solid rgba(110,178,255,0.14)',
                        background: 'rgba(255,255,255,0.03)',
                        color: '#dce9fa',
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ fontWeight: 600 }}>{lg.name}</div>
                      <div style={{ fontSize: 11, color: '#7ea1ca' }}>{lg.category} · {lg.formattedSize}</div>
                    </button>
                  ))}
                </div>
                <pre
                  style={{
                    background: '#040711',
                    border: '1px solid rgba(110,178,255,0.16)',
                    borderRadius: 10,
                    padding: 12,
                    fontSize: 11,
                    color: '#a8c6e8',
                    maxHeight: 360,
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                  }}
                >
                  {selectedLog ? selectedLog.content : '点击左侧日志条目查看详细内容...'}
                </pre>
              </div>
            </section>
          </div>
        ) : null}

        {/* ==================== 6. 配置、文档与 AI 指令 ==================== */}
        {tab === 'settings' ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            <h2 style={{ fontSize: 22, fontWeight: 700 }}>默认配置 · 中文文档中心 · AI 协作指令</h2>

            {config ? (
              <section style={panelCardStyle}>
                <h3 style={sectionTitleStyle}>工作室默认创作参数 (config/studio.config.json)</h3>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 12 }}>
                  <label style={fieldLabelStyle}>
                    <span>默认视频预设</span>
                    <select
                      value={config.defaults.videoPreset}
                      onChange={(e) =>
                        setConfig({ ...config, defaults: { ...config.defaults, videoPreset: e.target.value } })
                      }
                      style={inputStyle}
                    >
                      {presetList.map((pr: any) => (
                        <option key={pr.id} value={pr.id} style={{ color: '#0f172a' }}>{pr.label}</option>
                      ))}
                    </select>
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>默认帧率 (FPS)</span>
                    <input
                      type="number"
                      value={config.defaults.fps}
                      onChange={(e) =>
                        setConfig({ ...config, defaults: { ...config.defaults, fps: Number(e.target.value) || 30 } })
                      }
                      style={inputStyle}
                    />
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>Blender 预览采样</span>
                    <input
                      type="number"
                      value={config.defaults.blenderSamplesPreview}
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          defaults: { ...config.defaults, blenderSamplesPreview: Number(e.target.value) || 32 },
                        })
                      }
                      style={inputStyle}
                    />
                  </label>
                  <label style={fieldLabelStyle}>
                    <span>确定性随机种子 (Seed)</span>
                    <input
                      type="number"
                      value={config.defaults.seed}
                      onChange={(e) =>
                        setConfig({ ...config, defaults: { ...config.defaults, seed: Number(e.target.value) || 42 } })
                      }
                      style={inputStyle}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    runAction('save-cfg', async () => {
                      await apiJson('/api/config', {
                        method: 'POST',
                        body: JSON.stringify({ defaults: config.defaults }),
                      });
                      notify('默认配置已保存至 config/studio.config.json');
                    })
                  }
                  style={{ ...primaryBtnStyle, marginTop: 12 }}
                >
                  <CheckCircle2 size={14} /> 保存工作室默认配置
                </button>
              </section>
            ) : null}

            {/* AI 指令模板 */}
            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>Antigravity / Codex 常用中文创作指令模板</h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                {AI_PROMPTS.map((item) => (
                  <div
                    key={item.title}
                    style={{
                      background: 'rgba(255,255,255,0.03)',
                      border: '1px solid rgba(110,178,255,0.16)',
                      borderRadius: 10,
                      padding: 12,
                    }}
                  >
                    <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{item.title}</div>
                    <div style={{ fontSize: 12, color: '#9ab4d4', lineHeight: 1.55 }}>{item.prompt}</div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(item.prompt);
                        notify(`已复制指令：${item.title}`);
                      }}
                      style={{ ...secondaryBtnStyle, marginTop: 10 }}
                    >
                      <Copy size={13} /> 复制指令
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* 中文文档阅读器 */}
            <section style={panelCardStyle}>
              <h3 style={sectionTitleStyle}>
                <BookOpen size={15} /> 工作室中文文档库 ({docsList.length})
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 14 }}>
                <div style={{ maxHeight: 360, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {docsList.map((d) => (
                    <button
                      key={d.relPath}
                      type="button"
                      onClick={async () => {
                        const r = await apiJson<any>(`/api/docs/read?file=${encodeURIComponent(d.relPath)}`);
                        setSelectedDoc(r);
                      }}
                      style={{
                        textAlign: 'left',
                        padding: '8px 10px',
                        borderRadius: 8,
                        border: selectedDoc?.file === d.relPath ? '1px solid #38bdf8' : '1px solid rgba(110,178,255,0.14)',
                        background: 'rgba(255,255,255,0.03)',
                        color: '#dce9fa',
                        fontSize: 12,
                        cursor: 'pointer',
                      }}
                    >
                      {d.name}
                    </button>
                  ))}
                </div>
                <pre
                  style={{
                    background: '#040711',
                    border: '1px solid rgba(110,178,255,0.16)',
                    borderRadius: 10,
                    padding: 14,
                    fontSize: 12,
                    color: '#d4e5fa',
                    maxHeight: 360,
                    overflow: 'auto',
                    whiteSpace: 'pre-wrap',
                    lineHeight: 1.6,
                  }}
                >
                  {selectedDoc ? selectedDoc.content : '点击左侧任意中文文档阅读全文...'}
                </pre>
              </div>
            </section>
          </div>
        ) : null}

        {/* 图片灯箱 */}
        {lightboxImg ? (
          <div
            onClick={() => setLightboxImg(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.85)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 200,
              padding: 32,
            }}
          >
            <img
              src={lightboxImg.url}
              alt={lightboxImg.name}
              style={{ maxWidth: '92vw', maxHeight: '84vh', borderRadius: 10, boxShadow: '0 12px 48px #000' }}
            />
            <div style={{ marginTop: 10, color: '#cfe4ff', fontSize: 13 }}>{lightboxImg.name}（点击任意处关闭）</div>
          </div>
        ) : null}
      </main>
    </div>
  );
}

function StatCard({ title, value, sub }: { title: string; value: string; sub: string }) {
  return (
    <div style={panelCardStyle}>
      <div style={{ fontSize: 12, color: '#7ea1ca' }}>{title}</div>
      <div style={{ fontSize: 17, fontWeight: 700, marginTop: 6, color: '#f3f8ff' }}>{value}</div>
      <div style={{ fontSize: 11, color: '#9ab4d4', marginTop: 4 }}>{sub}</div>
    </div>
  );
}

const panelCardStyle: React.CSSProperties = {
  background: 'rgba(13, 22, 40, 0.85)',
  border: '1px solid rgba(110, 178, 255, 0.18)',
  borderRadius: 14,
  padding: 16,
};

const sectionTitleStyle: React.CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  fontSize: 15,
  fontWeight: 600,
  color: '#e6f1ff',
  marginBottom: 12,
};

const fieldLabelStyle: React.CSSProperties = {
  display: 'flex',
  flexDirection: 'column',
  gap: 6,
  fontSize: 12,
  color: '#a8c3e4',
};

const inputStyle: React.CSSProperties = {
  background: 'rgba(255, 255, 255, 0.06)',
  border: '1px solid rgba(110, 178, 255, 0.24)',
  borderRadius: 8,
  padding: '8px 10px',
  color: '#f1f7ff',
  fontSize: 13,
};

const primaryBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '8px 14px',
  borderRadius: 9,
  border: '1px solid rgba(56, 189, 248, 0.7)',
  background: 'rgba(14, 116, 184, 0.52)',
  color: '#f5fbff',
  fontSize: 12,
  fontWeight: 600,
  cursor: 'pointer',
};

const secondaryBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '8px 12px',
  borderRadius: 9,
  border: '1px solid rgba(148, 184, 232, 0.28)',
  background: 'rgba(255, 255, 255, 0.05)',
  color: '#dbeafe',
  fontSize: 12,
  cursor: 'pointer',
};

const dangerBtnStyle: React.CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  gap: 6,
  padding: '6px 12px',
  borderRadius: 8,
  border: '1px solid rgba(248, 113, 113, 0.5)',
  background: 'rgba(185, 28, 28, 0.35)',
  color: '#fee2e2',
  fontSize: 12,
  cursor: 'pointer',
};

const tagStyle: React.CSSProperties = {
  fontSize: 11,
  padding: '3px 8px',
  borderRadius: 6,
  background: 'rgba(56, 189, 248, 0.14)',
  border: '1px solid rgba(56, 189, 248, 0.3)',
  color: '#bae6fd',
};
