import { useEffect, useRef, useState } from 'react';
import {
  createChart,
  CandlestickSeries,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useT, interp } from '../messages';

const SYMBOL = 'btcusdt';
const INTERVAL = '1m';
const HISTORY_LIMIT = 240;

type ConnStatus = 'connecting' | 'live' | 'offline';
type TickDir = 'up' | 'down' | null;

interface Candle {
  time: UTCTimestamp;
  open: number;
  high: number;
  low: number;
  close: number;
}

export function LiveSignalSection() {
  const t = useT();
  const containerRef = useRef<HTMLDivElement>(null);
  const prevPriceRef = useRef<number | null>(null);
  const [price, setPrice] = useState<number | null>(null);
  const [tickDir, setTickDir] = useState<TickDir>(null);
  const [status, setStatus] = useState<ConnStatus>('connecting');
  const [change24h, setChange24h] = useState<number | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const chart = createChart(containerRef.current, {
      layout: {
        background: { color: 'transparent' },
        textColor: '#8c8c96',
        fontFamily: 'JetBrains Mono, ui-monospace, monospace',
      },
      grid: {
        vertLines: { color: 'rgba(255, 255, 255, 0.05)' },
        horzLines: { color: 'rgba(255, 255, 255, 0.05)' },
      },
      timeScale: {
        borderColor: '#222228',
        timeVisible: true,
        secondsVisible: false,
      },
      rightPriceScale: {
        borderColor: '#222228',
      },
      crosshair: {
        mode: 1,
        vertLine: { color: '#52525b', width: 1, style: 2 },
        horzLine: { color: '#52525b', width: 1, style: 2 },
      },
      autoSize: true,
    });

    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#2be88c',
      downColor: '#ff4d5e',
      borderUpColor: '#2be88c',
      borderDownColor: '#ff4d5e',
      wickUpColor: '#2be88c',
      wickDownColor: '#ff4d5e',
    });

    let cancelled = false;

    // Historical klines (public CDN-style endpoint, works globally)
    fetch(
      `https://data-api.binance.vision/api/v3/klines?symbol=${SYMBOL.toUpperCase()}&interval=${INTERVAL}&limit=${HISTORY_LIMIT}`,
    )
      .then((r) => {
        if (!r.ok) throw new Error(`rest ${r.status}`);
        return r.json();
      })
      .then((rows: unknown) => {
        if (cancelled || !Array.isArray(rows)) return;
        const candles: Candle[] = rows.map((row) => {
          const r = row as [number, string, string, string, string, ...unknown[]];
          return {
            time: Math.floor(r[0] / 1000) as UTCTimestamp,
            open: parseFloat(r[1]),
            high: parseFloat(r[2]),
            low: parseFloat(r[3]),
            close: parseFloat(r[4]),
          };
        });
        series.setData(candles);
        if (candles.length > 0) {
          const last = candles[candles.length - 1].close;
          const first = candles[0].open;
          prevPriceRef.current = last;
          setPrice(last);
          setChange24h(((last - first) / first) * 100);
        }
      })
      .catch(() => {
        // Silent — WS will populate as ticks arrive.
      });

    let ws: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let backoffMs = 1000;

    const connect = () => {
      if (cancelled) return;
      ws = new WebSocket(`wss://data-stream.binance.vision/ws/${SYMBOL}@kline_${INTERVAL}`);

      ws.onopen = () => {
        if (cancelled) return;
        backoffMs = 1000;
        setStatus('live');
      };

      ws.onerror = () => {
        if (!cancelled) setStatus('offline');
      };

      ws.onclose = () => {
        if (cancelled) return;
        setStatus('offline');
        reconnectTimer = setTimeout(connect, backoffMs);
        backoffMs = Math.min(backoffMs * 2, 30_000);
      };

      ws.onmessage = (event) => {
        if (cancelled) return;
        try {
          const msg = JSON.parse(event.data as string);
          const k = msg.k;
          if (!k) return;
          const candle: Candle = {
            time: Math.floor(k.t / 1000) as UTCTimestamp,
            open: parseFloat(k.o),
            high: parseFloat(k.h),
            low: parseFloat(k.l),
            close: parseFloat(k.c),
          };
          series.update(candle);

          const close = candle.close;
          const prev = prevPriceRef.current;
          if (prev !== null && close !== prev) {
            setTickDir(close > prev ? 'up' : 'down');
          }
          prevPriceRef.current = close;
          setPrice(close);
        } catch {
          // ignore malformed frames
        }
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
      chart.remove();
    };
  }, []);

  return (
    <section data-fx="candles" data-fx-side="right" data-fx-label="Live market" id="live-signal" className="py-20 border-t border-border-subtle">
      <div className="container-x">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-8">
          <div>
            <div className="text-sm font-semibold text-amber-700 uppercase tracking-wider mb-2 flex items-center gap-2">
              <StatusPill status={status} />
              {t.liveSignal.eyebrow}
            </div>
            <h2 className="text-3xl md:text-4xl font-bold tracking-tight">
              {t.liveSignal.headline}
            </h2>
            <p className="mt-2 text-sm text-slate-600">
              {t.liveSignal.sub}
            </p>
          </div>

          <PriceTicker price={price} direction={tickDir} change24h={change24h} />
        </div>

        <div className="card p-3 md:p-4 bg-gradient-to-br from-bg-surface to-bg-elevated">
          <div ref={containerRef} className="w-full h-[360px] md:h-[440px]" />
        </div>

        <div className="mt-5 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 text-xs text-slate-500 max-w-4xl">
          <p className="leading-relaxed">
            {interp(t.liveSignal.footnote, {
              source: <span className="text-slate-600">Binance spot WebSocket</span>,
              chainlink: <span className="text-slate-600">Chainlink price feeds</span>,
            })}
          </p>
          <a
            href="https://www.tradingview.com/lightweight-charts/"
            target="_blank"
            rel="noreferrer"
            className="flex-shrink-0 text-slate-500 hover:text-slate-700 transition-colors whitespace-nowrap"
          >
            {t.liveSignal.attribution}
          </a>
        </div>
      </div>
    </section>
  );
}

function PriceTicker({
  price,
  direction,
  change24h,
}: {
  price: number | null;
  direction: TickDir;
  change24h: number | null;
}) {
  const t = useT();
  const tickColor =
    direction === 'up'
      ? 'text-green-600'
      : direction === 'down'
        ? 'text-rose-600'
        : 'text-ink';

  const changeColor =
    change24h === null
      ? 'text-slate-500'
      : change24h >= 0
        ? 'text-green-600'
        : 'text-rose-600';

  return (
    <div className="font-mono text-right">
      <div className="text-[10px] text-slate-500 uppercase tracking-[0.2em] mb-1">{t.liveSignal.pair}</div>
      <div className={`text-3xl md:text-5xl font-bold tabular-nums transition-colors duration-150 ${tickColor}`}>
        {price === null
          ? '—'
          : `$${price.toLocaleString('en-US', {
              minimumFractionDigits: 2,
              maximumFractionDigits: 2,
            })}`}
      </div>
      {change24h !== null && (
        <div className={`text-sm font-semibold mt-1 ${changeColor}`}>
          {change24h >= 0 ? '+' : ''}
          {change24h.toFixed(2)}% <span className="text-slate-500 font-normal">{t.liveSignal.sessionLabel}</span>
        </div>
      )}
    </div>
  );
}

function StatusPill({ status }: { status: ConnStatus }) {
  const t = useT();
  if (status === 'live') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-green-50 border border-green-200 text-[10px] font-bold text-green-600 uppercase tracking-wider">
        <span className="w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse" />
        {t.liveSignal.statusLive}
      </span>
    );
  }
  if (status === 'offline') {
    return (
      <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-rose-50 border border-rose-200 text-[10px] font-bold text-rose-600 uppercase tracking-wider">
        <span className="w-1.5 h-1.5 rounded-full bg-rose-500" />
        {t.liveSignal.statusOffline}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-700 uppercase tracking-wider">
      <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
      {t.liveSignal.statusConnecting}
    </span>
  );
}
