export default function HotspotMock({
  profile = {},
  repos = [],
  profileReadmeExists = false,
  heatmapCells = [],
  activeHotspot = null,
  onSelectHotspot,
}) {
  const pinnedSlots = Array.from({ length: 6 }, (_, i) => repos[i] || null);
  const previewCells = (heatmapCells || []).slice(-35);

  const boxStyle = (id) => ({
    position: 'relative',
    padding: 12,
    borderRadius: 12,
    border: activeHotspot === id ? '2px solid var(--accent)' : '1px solid var(--border)',
    background: activeHotspot === id ? 'var(--accent-soft)' : 'var(--bg-subtle)',
    transition: 'border-color 0.2s ease, background 0.2s ease',
  });

  const HotspotBadge = ({ id, label }) => (
    <button
      type="button"
      onClick={() => onSelectHotspot?.(id)}
      aria-label={`Hotspot ${id}: ${label}`}
      aria-pressed={activeHotspot === id}
      style={{
        position: 'absolute',
        top: -10,
        right: -8,
        minWidth: 28,
        height: 28,
        borderRadius: 9999,
        border: '2px solid var(--bg-card)',
        background: activeHotspot === id ? 'var(--status-pass)' : 'var(--accent)',
        color: '#FFFFFF',
        fontWeight: 800,
        fontSize: '0.78rem',
        cursor: 'pointer',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.22)',
      }}
    >
      {id}
    </button>
  );

  return (
    <div style={{ display: 'grid', gap: 12 }} aria-label="First impression GitHub profile layout">
      {/* Hotspot 1: Photo & Name */}
      <div style={boxStyle(1)}>
        <HotspotBadge id={1} label="Photo and name" />
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <img
            src={profile.avatarUrl || 'https://avatars.githubusercontent.com/u/583231?v=4'}
            alt={`${profile.login || 'developer'} avatar`}
            width={44}
            height={44}
            style={{ borderRadius: 9999, border: '1px solid var(--border)', flexShrink: 0 }}
          />
          <div style={{ minWidth: 0 }}>
            <div style={{ fontWeight: 700, fontSize: '0.96rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {profile.name || profile.login || 'Developer'}
            </div>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-slate)' }}>@{profile.login || 'username'}</div>
          </div>
        </div>
      </div>

      {/* Hotspot 2: Bio */}
      <div style={boxStyle(2)}>
        <HotspotBadge id={2} label="Bio" />
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-slate)', textTransform: 'uppercase', marginBottom: 4 }}>
          Bio &amp; Links
        </div>
        <div style={{ fontSize: '0.86rem', color: profile.bio ? 'var(--text-primary)' : 'var(--status-warning)' }}>
          {profile.bio || 'No bio added yet — clear role keywords help recruiters immediately.'}
        </div>
      </div>

      {/* Hotspot 4: Profile README header */}
      <div style={boxStyle(4)}>
        <HotspotBadge id={4} label="Profile README header" />
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-slate)', textTransform: 'uppercase', marginBottom: 4 }}>
          Profile README ({profile.login || 'user'}/README.md)
        </div>
        <div style={{ fontSize: '0.84rem', color: profileReadmeExists ? 'var(--status-pass)' : 'var(--status-warning)' }}>
          {profileReadmeExists
            ? '✓ Profile README detected — introduces stack, highlights & contact links.'
            : 'Missing Profile README banner — top of page shows repositories directly.'}
        </div>
      </div>

      {/* Hotspot 3: 6 Pinned Repo Tiles */}
      <div style={boxStyle(3)}>
        <HotspotBadge id={3} label="Pinned repositories" />
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-slate)', textTransform: 'uppercase', marginBottom: 8 }}>
          Pinned Repositories (6 slots)
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 8 }}>
          {pinnedSlots.map((repo, idx) => (
            <div
              key={repo ? repo.name : `slot-${idx}`}
              style={{
                padding: '8px 10px',
                borderRadius: 8,
                background: 'var(--bg-card)',
                border: '1px solid var(--border)',
                fontSize: '0.78rem',
              }}
            >
              <div style={{ fontWeight: 700, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {repo ? repo.name : 'Empty pin slot'}
              </div>
              <div style={{ color: 'var(--text-slate)', fontSize: '0.72rem', marginTop: 2 }}>
                {repo ? `${repo.language || 'Code'} · ★ ${repo.stars ?? 0}` : 'Pin a featured repo'}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Hotspot 5: Activity Graph */}
      <div style={boxStyle(5)}>
        <HotspotBadge id={5} label="Activity graph" />
        <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-slate)', textTransform: 'uppercase', marginBottom: 6 }}>
          Recent Contribution Activity
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(14, minmax(0, 1fr))', gap: 3 }} aria-hidden="true">
          {(previewCells.length ? previewCells : Array.from({ length: 28 }, (_, i) => ({ level: i % 3 }))).map(
            (cell, i) => (
              <div
                key={i}
                className="heatmap-cell"
                data-level={cell.level ?? 0}
                style={{ minHeight: 10 }}
              />
            )
          )}
        </div>
      </div>
    </div>
  );
}
