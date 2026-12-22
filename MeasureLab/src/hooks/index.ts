import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { loadRecords, subscribeRecords } from '@/lib/data/store';

/**
 * 每帧回调。callback 接收距上一帧的秒数 dt（已限制最大 0.05s，防止切换标签后跳变）。
 * running=false 时暂停。
 */
export function useAnimationFrame(callback: (dt: number, now: number) => void, running = true) {
  const cb = useRef(callback);
  useLayoutEffect(() => {
    cb.current = callback;
  });
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      cb.current(dt, now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running]);
}

/** 与 localStorage 同步的状态 */
export function usePersistentState<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(`measurelab.${key}`);
      return raw ? ({ ...initial, ...JSON.parse(raw) } as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(`measurelab.${key}`, JSON.stringify(value));
    } catch {
      /* 忽略 */
    }
  }, [key, value]);
  return [value, setValue];
}

/** 对象型参数状态：set('freq', 100) 方式局部更新 */
export function useParams<T extends object>(initial: T) {
  const [params, setParams] = useState<T>(initial);
  const set = useCallback(<K extends keyof T>(k: K, v: T[K]) => setParams((p) => ({ ...p, [k]: v })), []);
  const reset = useCallback(() => setParams(initial), [initial]);
  return [params, set, setParams, reset] as const;
}

/** 监听元素尺寸 */
export function useElementSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect;
      setSize((s) => (s.width === width && s.height === height ? s : { width, height }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

/** 节流后的值：高频变化的数据以固定频率刷新图表 */
export function useThrottledValue<T>(value: T, ms = 50): T {
  const [v, setV] = useState(value);
  const last = useRef(0);
  useEffect(() => {
    const now = performance.now();
    const wait = Math.max(0, ms - (now - last.current));
    const id = setTimeout(() => {
      last.current = performance.now();
      setV(value);
    }, wait);
    return () => clearTimeout(id);
  }, [value, ms]);
  return v;
}

export function useRecords() {
  return useSyncExternalStore(subscribeRecords, loadRecords, loadRecords);
}

/** 订阅 hash 路由 */
export function useHashRoute(): string {
  const get = () => window.location.hash.replace(/^#\/?/, '').split('?')[0] || '';
  const [route, setRoute] = useState(get);
  useEffect(() => {
    const on = () => setRoute(get());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
