/**
 * Animated inline-SVG browser illustration showing a sample score gauge,
 * growing category bars, and a pass/warning/fail checklist.
 * Zero external image dependencies.
 */
export default function HeroIllustration() {
  return (
    <div className="hero-illustration-wrap">
      <svg
        viewBox="0 0 760 340"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        role="img"
        aria-label="Preview of a BugBuster Lab website scan showing an 82 score gauge, category bars, and pass warning fail checklist"
        style={{
          width: '100%',
          height: 'auto',
          borderRadius: 20,
          boxShadow: '0 22px 48px -14px rgba(15, 23, 42, 0.16)',
        }}
      >
        {/* Browser window frame */}
        <rect x="0" y="0" width="760" height="340" rx="20" fill="#FFFFFF" stroke="#E2E8F0" strokeWidth="2" />
        <rect x="0" y="0" width="760" height="44" rx="20" fill="#0F172A" />
        <rect x="0" y="24" width="760" height="20" fill="#0F172A" />

        {/* Window traffic lights */}
        <circle cx="24" cy="22" r="5" fill="#EF4444" />
        <circle cx="42" cy="22" r="5" fill="#F59E0B" />
        <circle cx="60" cy="22" r="5" fill="#22C55E" />

        {/* Address bar */}
        <rect x="190" y="10" width="380" height="24" rx="12" fill="#1E293B" />
        <text x="380" y="26" textAnchor="middle" fill="#CBD5E1" fontSize="11" fontFamily="Inter, sans-serif">
          bugbuster.lab/report/example.com · Sample data
        </text>

        {/* Left panel: Score gauge */}
        <rect x="24" y="64" width="210" height="252" rx="16" fill="#F8FAFC" stroke="#E2E8F0" />
        <text x="129" y="92" textAnchor="middle" fill="#475569" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
          Overall Health Score
        </text>

        <circle cx="129" cy="172" r="54" stroke="#E2E8F0" strokeWidth="10" fill="none" />
        <circle
          cx="129"
          cy="172"
          r="54"
          stroke="#4F46E5"
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray="339.29"
          strokeDashoffset="61"
          transform="rotate(-90 129 172)"
          fill="none"
        />
        <text x="129" y="176" textAnchor="middle" fill="#0F172A" fontSize="30" fontWeight="700" fontFamily="Inter, sans-serif">
          82
        </text>
        <text x="129" y="196" textAnchor="middle" fill="#15803D" fontSize="11" fontWeight="700" fontFamily="Inter, sans-serif">
          Good · Sample
        </text>

        <rect x="52" y="252" width="154" height="36" rx="10" fill="#EEF2FF" />
        <text x="129" y="274" textAnchor="middle" fill="#4F46E5" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
          3 quick fixes found
        </text>

        {/* Middle panel: Growing bar charts */}
        <rect x="252" y="64" width="234" height="252" rx="16" fill="#F8FAFC" stroke="#E2E8F0" />
        <text x="272" y="92" fill="#0F172A" fontSize="13" fontWeight="700" fontFamily="Inter, sans-serif">
          Category Breakdown
        </text>

        {/* Performance 78 */}
        <text x="272" y="124" fill="#475569" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
          Performance
        </text>
        <text x="466" y="124" textAnchor="end" fill="#B45309" fontSize="12" fontWeight="700" fontFamily="Inter, sans-serif">
          78
        </text>
        <rect x="272" y="132" width="194" height="10" rx="5" fill="#E2E8F0" />
        <rect className="svg-bar-grow" x="272" y="132" width="151" height="10" rx="5" fill="#B45309" />

        {/* SEO 91 */}
        <text x="272" y="172" fill="#475569" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
          SEO
        </text>
        <text x="466" y="172" textAnchor="end" fill="#15803D" fontSize="12" fontWeight="700" fontFamily="Inter, sans-serif">
          91
        </text>
        <rect x="272" y="180" width="194" height="10" rx="5" fill="#E2E8F0" />
        <rect className="svg-bar-grow" x="272" y="180" width="176" height="10" rx="5" fill="#15803D" />

        {/* Security 70 */}
        <text x="272" y="220" fill="#475569" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
          Security
        </text>
        <text x="466" y="220" textAnchor="end" fill="#B45309" fontSize="12" fontWeight="700" fontFamily="Inter, sans-serif">
          70
        </text>
        <rect x="272" y="228" width="194" height="10" rx="5" fill="#E2E8F0" />
        <rect className="svg-bar-grow" x="272" y="228" width="136" height="10" rx="5" fill="#B45309" />

        {/* Accessibility 64 */}
        <text x="272" y="268" fill="#475569" fontSize="12" fontWeight="600" fontFamily="Inter, sans-serif">
          Accessibility
        </text>
        <text x="466" y="268" textAnchor="end" fill="#B45309" fontSize="12" fontWeight="700" fontFamily="Inter, sans-serif">
          64
        </text>
        <rect x="272" y="276" width="194" height="10" rx="5" fill="#E2E8F0" />
        <rect className="svg-bar-grow" x="272" y="276" width="124" height="10" rx="5" fill="#4F46E5" />

        {/* Right panel: Pass / Warn / Fail list */}
        <rect x="504" y="64" width="232" height="252" rx="16" fill="#F8FAFC" stroke="#E2E8F0" />
        <text x="522" y="92" fill="#0F172A" fontSize="13" fontWeight="700" fontFamily="Inter, sans-serif">
          Top Checks
        </text>

        {/* Fail row */}
        <rect x="520" y="110" width="200" height="54" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
        <rect x="530" y="120" width="42" height="18" rx="9" fill="#FEE2E2" />
        <text x="551" y="133" textAnchor="middle" fill="#B91C1C" fontSize="10" fontWeight="700" fontFamily="Inter, sans-serif">
          Fail
        </text>
        <text x="530" y="154" fill="#0F172A" fontSize="11.5" fontWeight="600" fontFamily="Inter, sans-serif">
          Hero image too large
        </text>

        {/* Warning row */}
        <rect x="520" y="176" width="200" height="54" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
        <rect x="530" y="186" width="60" height="18" rx="9" fill="#FEF3C7" />
        <text x="560" y="199" textAnchor="middle" fill="#B45309" fontSize="10" fontWeight="700" fontFamily="Inter, sans-serif">
          Warning
        </text>
        <text x="530" y="220" fill="#0F172A" fontSize="11.5" fontWeight="600" fontFamily="Inter, sans-serif">
          Missing security headers
        </text>

        {/* Pass row */}
        <rect x="520" y="242" width="200" height="54" rx="10" fill="#FFFFFF" stroke="#E2E8F0" />
        <rect x="530" y="252" width="46" height="18" rx="9" fill="#DCFCE7" />
        <text x="553" y="265" textAnchor="middle" fill="#15803D" fontSize="10" fontWeight="700" fontFamily="Inter, sans-serif">
          Pass
        </text>
        <text x="530" y="286" fill="#0F172A" fontSize="11.5" fontWeight="600" fontFamily="Inter, sans-serif">
          SSL certificate valid
        </text>
      </svg>
    </div>
  );
}
