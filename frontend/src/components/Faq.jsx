import { useState } from 'react';

const FAQ_ITEMS = [
  {
    id: 'free-plan',
    question: 'What is included in the free plan?',
    answer:
      'Every visitor gets 3 free website checks per day covering speed, SEO, security, accessibility, and traffic estimates—complete with plain-language explanations and step-by-step fix instructions.',
  },
  {
    id: 'traffic-accuracy',
    question: 'How accurate are the traffic & popularity results?',
    answer:
      'Every scan queries the live Tranco Top-1M global domain ranking API and inspects your HTML for active analytics scripts plus organic/social readiness signals. Private monthly visit counts require your own Google Analytics or Search Console access, so we never invent estimates.',
  },
  {
    id: 'no-install',
    question: 'Do I need to install a script or plugin on my website?',
    answer:
      'No installation is needed. Just enter any public web address and BugBuster Lab inspects speed signals, HTML metadata, SSL/headers, and accessibility automatically from the outside.',
  },
];

/**
 * Accessible FAQ accordion with ARIA expanded/controls attributes.
 */
export default function Faq() {
  const [openId, setOpenId] = useState(FAQ_ITEMS[0].id);

  const toggle = (id) => {
    setOpenId((prev) => (prev === id ? null : id));
  };

  return (
    <div className="faq-list">
      {FAQ_ITEMS.map((item) => {
        const isOpen = openId === item.id;
        const panelId = `faq-panel-${item.id}`;
        const headingId = `faq-heading-${item.id}`;
        return (
          <div key={item.id} className="card faq-item">
            <h3 id={headingId} style={{ margin: 0 }}>
              <button
                type="button"
                className="faq-trigger"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => toggle(item.id)}
              >
                <span>{item.question}</span>
                <svg
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  aria-hidden="true"
                  style={{
                    flexShrink: 0,
                    transform: isOpen ? 'rotate(180deg)' : 'rotate(0deg)',
                    transition: 'transform 0.2s ease',
                  }}
                >
                  <path
                    d="M6 9L12 15L18 9"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </h3>
            {isOpen && (
              <div id={panelId} role="region" aria-labelledby={headingId} className="faq-panel">
                {item.answer}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
