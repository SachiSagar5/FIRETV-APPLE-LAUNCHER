import { SpeedTestEvent } from './firetvBridge';

/**
 * Runs a real browser-based ping & download speed test against Cloudflare's
 * public CORS-enabled speed test endpoint when outside the native Fire TV APK.
 */
export async function runBrowserSpeedTest(
  signal: AbortSignal,
  onEvent: (event: SpeedTestEvent) => void
): Promise<void> {
  try {
    onEvent({ type: 'phase', phase: 'ping' });
    const samples: number[] = [];

    for (let i = 0; i < 3; i++) {
      if (signal.aborted) {
        onEvent({ type: 'cancelled' });
        return;
      }
      try {
        const t0 = performance.now();
        await fetch(`https://speed.cloudflare.com/__down?bytes=0&cb=${Date.now()}_${i}`, {
          cache: 'no-store',
          signal,
        });
        const elapsed = performance.now() - t0;
        samples.push(elapsed);
        const avg = samples.reduce((a, b) => a + b, 0) / samples.length;
        onEvent({
          type: 'ping',
          pingMs: Math.round(avg),
          minMs: Math.round(Math.min(...samples)),
        });
      } catch (err) {
        if (signal.aborted) {
          onEvent({ type: 'cancelled' });
          return;
        }
        // continue trying remaining samples
        void err;
      }
    }

    const pingMs =
      samples.length > 0
        ? Math.round(samples.reduce((a, b) => a + b, 0) / samples.length)
        : -1;
    const jitterMs =
      samples.length >= 2
        ? Math.round(
            samples
              .slice(1)
              .reduce((sum, val, i) => sum + Math.abs(val - samples[i]), 0) /
              (samples.length - 1)
          )
        : 0;

    onEvent({ type: 'phase', phase: 'download', pingMs, jitterMs });

    const expectedBytes = 5_000_000;
    const res = await fetch(
      `https://speed.cloudflare.com/__down?bytes=${expectedBytes}&cb=${Date.now()}`,
      { cache: 'no-store', signal }
    );
    if (!res.ok) {
      throw new Error(`Speed test server returned HTTP ${res.status}`);
    }

    const startMs = performance.now();
    let totalRead = 0;
    let peakMbps = 0;
    let lastEmitMs = 0;

    if (res.body && typeof res.body.getReader === 'function') {
      const reader = res.body.getReader();
      while (true) {
        if (signal.aborted) {
          try {
            await reader.cancel();
          } catch {
            // ignore
          }
          onEvent({ type: 'cancelled' });
          return;
        }
        const { done, value } = await reader.read();
        if (done) break;
        if (value) totalRead += value.byteLength;
        const elapsedSec = Math.max(0.05, (performance.now() - startMs) / 1000);
        const mbps = (totalRead * 8) / (elapsedSec * 1_000_000);
        if (elapsedSec >= 0.2 && mbps > peakMbps) peakMbps = mbps;

        const now = performance.now();
        if (now - lastEmitMs >= 120) {
          lastEmitMs = now;
          const progress = Math.min(100, Math.round((totalRead * 100) / expectedBytes));
          onEvent({
            type: 'progress',
            mbps: Math.round(mbps * 10) / 10,
            peakMbps: Math.round(peakMbps * 10) / 10,
            progress,
            bytes: totalRead,
          });
        }
      }
    } else {
      const buf = await res.arrayBuffer();
      totalRead = buf.byteLength;
    }

    const totalSec = Math.max(0.05, (performance.now() - startMs) / 1000);
    const finalMbps = Math.round(((totalRead * 8) / (totalSec * 1_000_000)) * 10) / 10;
    const roundedPeak = Math.round(Math.max(peakMbps, finalMbps) * 10) / 10;

    onEvent({
      type: 'done',
      downloadMbps: finalMbps,
      peakMbps: roundedPeak,
      pingMs,
      jitterMs,
      bytes: totalRead,
    });
  } catch (err) {
    if (signal.aborted) {
      onEvent({ type: 'cancelled' });
      return;
    }
    const msg =
      err instanceof Error && err.message
        ? err.message
        : 'Could not reach speed test server. Check your connection.';
    onEvent({ type: 'error', message: msg });
  }
}
