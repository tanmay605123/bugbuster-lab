import { useRef, useState } from 'react';
import { hapticTap } from '../utils/native.js';

const THRESHOLD = 64;

/**
 * Touch pull-to-refresh wrapper for mobile lists like Scan History.
 */
export default function PullToRefresh({ onRefresh, refreshing = false, children }) {
  const startYRef = useRef(null);
  const [pullDistance, setPullDistance] = useState(0);

  function handleTouchStart(e) {
    if (window.scrollY > 4 || refreshing) return;
    startYRef.current = e.touches[0].clientY;
  }

  function handleTouchMove(e) {
    if (startYRef.current === null || refreshing) return;
    const delta = e.touches[0].clientY - startYRef.current;
    if (delta > 0) {
      setPullDistance(Math.min(delta * 0.45, 84));
    }
  }

  async function handleTouchEnd() {
    if (startYRef.current === null) return;
    const reached = pullDistance >= THRESHOLD;
    startYRef.current = null;
    setPullDistance(0);
    if (reached && onRefresh) {
      hapticTap('medium');
      await onRefresh();
    }
  }

  return (
    <div
      className="pull-refresh"
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
    >
      {(pullDistance > 8 || refreshing) && (
        <div
          className="pull-refresh__indicator"
          style={{ height: refreshing ? 44 : Math.max(24, pullDistance) }}
          role="status"
          aria-live="polite"
        >
          <span className={`pull-refresh__spinner${refreshing ? ' is-spinning' : ''}`} aria-hidden="true" />
          <span>{refreshing ? 'Refreshing…' : pullDistance >= THRESHOLD ? 'Release to refresh' : 'Pull to refresh'}</span>
        </div>
      )}
      {children}
    </div>
  );
}
